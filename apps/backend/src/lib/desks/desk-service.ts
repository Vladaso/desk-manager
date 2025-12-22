import type { DeskCommandSource, DeskDesiredState, DeskTwin } from './types'
import { WiFi2BleRequestError, type WiFi2BleClient } from '../api/wifi2ble-client'
import { DeskTwinStore } from './twin-store'

type MoveCommandParams = {
  deskId: string
  positionMm: number
  source: DeskDesiredState['source']
  requestedByUserId?: string
  priority?: number
  idempotencyKey?: string
  holdMs?: number
}

const PRIORITY_BY_SOURCE: Record<DeskCommandSource, number> = {
  admin: 100,
  cleaning: 90,
  employee: 70,
  schedule: 50,
  system: 30,
}

const HOLD_WINDOW_MS_BY_SOURCE: Record<DeskCommandSource, number> = {
  // Give admin and cleaning commands a longer “lock” so simulator/user noise cannot override immediately.
  admin: 180_000,
  cleaning: 120_000,
  employee: 90_000,
  schedule: 60_000,
  system: 30_000,
}

const mapGatewayError = (error: unknown) => {
  if (error instanceof WiFi2BleRequestError) {
    if (error.status === 404) {
      return {
        errorCode: 'desk_unreachable',
        errorMessage: 'Desk not reachable via WiFi2BLE gateway',
      }
    }
    if (error.status === 401 || error.status === 403) {
      return {
        errorCode: 'gateway_unauthorized',
        errorMessage: 'WiFi2BLE gateway authorization failed',
      }
    }
    if (error.status >= 500) {
      return {
        errorCode: 'gateway_error',
        errorMessage: 'WiFi2BLE gateway returned an error',
      }
    }
    return {
      errorCode: 'gateway_bad_request',
      errorMessage: 'WiFi2BLE gateway rejected the request',
    }
  }

  if (error instanceof Error) {
    return {
      errorCode: 'gateway_unreachable',
      errorMessage: error.message,
    }
  }

  return {
    errorCode: 'gateway_unreachable',
    errorMessage: 'WiFi2BLE gateway request failed',
  }
}
export class DeskService {
  private lastKnownDeskIds: string[] = []
  private lastDeskListAt = 0

  private async listDeskIdsWithRetry(retries = 1, delayMs = 200): Promise<string[]> {
    let lastError: unknown
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await this.client.listDeskIds()
      } catch (error) {
        lastError = error
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, delayMs))
        }
      }
    }
    throw lastError
  }

  constructor(
    private readonly organizationId: string,
    private readonly client: WiFi2BleClient,
    private readonly store = new DeskTwinStore()
  ) {}

  async syncAllDesks(): Promise<DeskTwin[]> {
    let ids: string[] = []
    const now = Date.now()
    const shouldRefreshList =
      this.lastKnownDeskIds.length === 0 || now - this.lastDeskListAt > 30_000
    try {
      if (shouldRefreshList) {
        ids = await this.listDeskIdsWithRetry()
        if (ids.length) {
          const union = new Set([...this.lastKnownDeskIds, ...ids])
          this.lastKnownDeskIds = [...union]
          ids = [...this.lastKnownDeskIds]
        }
        this.lastDeskListAt = now
      } else {
        ids = [...this.lastKnownDeskIds]
      }
    } catch (error) {
      if (this.lastKnownDeskIds.length) {
        const message = error instanceof Error ? error.message : 'Unknown error'
        console.warn(
          `[DeskService] failed to list desks (${message}). Falling back to cached IDs (${this.lastKnownDeskIds.length}).`
        )
        ids = [...this.lastKnownDeskIds]
      } else {
        const storedIds = await this.store.listDeskIdsByOrganization(this.organizationId)
        if (storedIds.length) {
          this.lastKnownDeskIds = [...storedIds]
          ids = [...storedIds]
        } else {
          throw error
        }
      }
    }

    const results: Array<DeskTwin | null> = []
    const chunkSize = 3
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize)
      const chunkResults = await Promise.all(chunk.map((id) => this.syncDesk(id)))
      results.push(...chunkResults)
      if (i + chunkSize < ids.length) {
        await new Promise((resolve) => setTimeout(resolve, 80))
      }
    }
    return results.filter((desk): desk is DeskTwin => Boolean(desk))
  }

  async syncDesk(deskId: string): Promise<DeskTwin | null> {
    try {
      const snapshot = await this.client.getDeskSnapshot(deskId)
      if (!snapshot) {
        return this.store.markDeskOffline({
          organizationId: this.organizationId,
          deskId,
        })
      }

      return this.store.upsertDeskAndShadow({
        organizationId: this.organizationId,
        deskId,
        snapshot,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error(`[DeskService] failed to sync desk ${deskId}: ${message}`)
      return this.store.markDeskOffline({
        organizationId: this.organizationId,
        deskId,
      })
    }
  }

  async sendMoveCommand(params: MoveCommandParams) {
    const { deskId, positionMm, source, requestedByUserId, priority, idempotencyKey } = params
    const resolvedPriority = priority ?? PRIORITY_BY_SOURCE[source] ?? 50

    // Basic arbitration: supersede lower/equal priority, reject if higher-priority command is active
    const existingShadow = await this.store.getShadow(deskId)
    const activeDesired = existingShadow?.desired

    const now = new Date()
    const holdWindowMs =
      params.holdMs && params.holdMs > 0
        ? Math.min(params.holdMs, 10 * 60_000) // cap at 10 minutes
        : (HOLD_WINDOW_MS_BY_SOURCE[source] ?? 30_000)

    const reuseActiveCommand =
      Boolean(activeDesired?.commandId) &&
      Boolean(activeDesired?.idempotencyKey) &&
      Boolean(idempotencyKey) &&
      activeDesired?.idempotencyKey === idempotencyKey

    if (activeDesired?.commandId && !reuseActiveCommand) {
      const activePriority = activeDesired.priority ?? resolvedPriority
      if (activePriority > resolvedPriority) {
        throw new Error('Desk has an active higher-priority command')
      }
      // supersede the active command
      await this.store.updateCommandStatus(activeDesired.commandId, 'canceled', {
        errorCode: 'superseded',
        errorMessage: 'Superseded by higher or equal priority command',
      })
    }

    if (reuseActiveCommand && activeDesired?.commandId) {
      const holdUntil = new Date(now.getTime() + holdWindowMs)
      await this.store.updateDesired(deskId, {
        positionMm,
        source,
        priority: activeDesired.priority ?? resolvedPriority,
        requestedAt: activeDesired.requestedAt ?? now,
        startedAt: activeDesired.startedAt ?? now,
        holdUntil,
        idempotencyKey,
        lastAssertAt: now,
      })

      try {
        const response = await this.client.updateDeskState(deskId, {
          position_mm: positionMm,
        })

        await this.store.updateCommandStatus(activeDesired.commandId, 'running')

        return {
          commandId: activeDesired.commandId,
          response,
        }
      } catch (error) {
        const { errorCode, errorMessage } = mapGatewayError(error)
        await this.store.updateCommandStatus(activeDesired.commandId, 'failed', {
          errorCode,
          errorMessage,
        })
        const latestShadow = await this.store.getShadow(deskId)
        if (latestShadow?.desired?.commandId === activeDesired.commandId) {
          await this.store.updateDesired(deskId, { commandId: undefined })
        }
        throw error
      }
    }
    const desiredState: DeskDesiredState = {
      positionMm,
      source,
      priority: resolvedPriority,
      requestedAt: now,
      idempotencyKey,
      startedAt: now,
      lastAssertAt: now,
      holdUntil: new Date(now.getTime() + holdWindowMs),
    }

    const commandId = await this.store.createCommand({
      deskId,
      source,
      payload: { position_mm: positionMm },
      priority: resolvedPriority,
      requestedByUserId,
      idempotencyKey,
    })

    await this.store.setDesiredState(deskId, {
      ...desiredState,
      commandId,
    })

    try {
      const response = await this.client.updateDeskState(deskId, {
        position_mm: positionMm,
      })

      await this.store.updateCommandStatus(commandId, 'running')

      return {
        commandId,
        response,
      }
    } catch (error) {
      const { errorCode, errorMessage } = mapGatewayError(error)
      await this.store.updateCommandStatus(commandId, 'failed', {
        errorCode,
        errorMessage,
      })
      const latestShadow = await this.store.getShadow(deskId)
      if (latestShadow?.desired?.commandId === commandId) {
        await this.store.updateDesired(deskId, { commandId: undefined })
      }
      throw error
    }
  }

  async reassertTarget(deskId: string, positionMm: number) {
    await this.client.updateDeskState(deskId, { position_mm: positionMm })
  }
}
