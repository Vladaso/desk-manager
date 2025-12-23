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

const isTransientNetworkError = (error: unknown) => {
  if (!error || typeof error !== 'object') {
    return false
  }

  if (error instanceof Error) {
    const message = error.message.toLowerCase()
    if (message.includes('fetch failed') || message.includes('network')) {
      return true
    }
  }

  const name = (error as { name?: string }).name
  return name === 'AggregateError'
}

const ACTIVE_DESK_MAX_AGE_MS = 6 * 60 * 60 * 1000
const MIN_DESK_LIST_RATIO = 0.7
const SNAPSHOT_RETRY_DELAY_MS = 150

export class DeskService {
  private static syncLocks = new Map<string, Promise<DeskTwin[]>>()
  private lastKnownDeskIds: string[] = []
  private lastDeskListAt = 0
  private lastPruneAt = 0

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

  private async getDeskSnapshotWithRetry(deskId: string, retries = 1): Promise<DeskTwin | null> {
    let lastError: unknown
    for (let attempt = 0; attempt <= retries; attempt++) {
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
        lastError = error
        if (attempt < retries && isTransientNetworkError(error)) {
          await new Promise((resolve) => setTimeout(resolve, SNAPSHOT_RETRY_DELAY_MS))
          continue
        }
        throw error
      }
    }
    throw lastError
  }

  constructor(
    private readonly organizationId: string,
    private readonly client: WiFi2BleClient,
    private readonly store = new DeskTwinStore()
  ) {}

  async syncAllDesks(options: { forceList?: boolean } = {}): Promise<DeskTwin[]> {
    const existing = DeskService.syncLocks.get(this.organizationId)
    if (existing) {
      if (!options.forceList) {
        return existing
      }
      await existing
      const current = DeskService.syncLocks.get(this.organizationId)
      if (current) {
        return current
      }
    }

    const execute = async () => {
      let ids: string[] = []
      const activeIds = options.forceList
        ? []
        : await this.store.listActiveDeskIdsByOrganization(
            this.organizationId,
            ACTIVE_DESK_MAX_AGE_MS
          )

      const now = Date.now()
      const shouldRefreshList =
        options.forceList ||
        this.lastKnownDeskIds.length === 0 ||
        now - this.lastDeskListAt > 30_000

      if (shouldRefreshList) {
        try {
          ids = await this.listDeskIdsWithRetry()
          if (ids.length) {
            if (
              !options.forceList &&
              this.lastKnownDeskIds.length &&
              ids.length < Math.ceil(this.lastKnownDeskIds.length * MIN_DESK_LIST_RATIO)
            ) {
              console.warn(
                `[DeskService] ignoring short desk list (${ids.length}/${this.lastKnownDeskIds.length}). Keeping cached IDs.`
              )
              ids = [...this.lastKnownDeskIds]
            } else {
              this.lastKnownDeskIds = [...ids]
            }
          }
          this.lastDeskListAt = now
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown error'
          const cause =
            error instanceof Error && error.cause ? ` (cause: ${String(error.cause)})` : ''
          if (this.lastKnownDeskIds.length) {
            console.warn(
              `[DeskService] failed to list desks (${message}${cause}). Falling back to cached IDs (${this.lastKnownDeskIds.length}).`
            )
            ids = [...this.lastKnownDeskIds]
          } else if (activeIds.length) {
            ids = activeIds
          } else if (isTransientNetworkError(error)) {
            console.warn(`[DeskService] transient list failure (${message}${cause}).`)
            return []
          } else {
            throw error
          }
        }
      }

      if (!ids.length) {
        if (this.lastKnownDeskIds.length) {
          ids = [...this.lastKnownDeskIds]
        } else if (activeIds.length) {
          ids = activeIds
        }
      }

      const results: DeskTwin[] = []
      const transientIds: string[] = []
      for (let i = 0; i < ids.length; i++) {
        const result = await this.syncDesk(ids[i], transientIds)
        if (result) {
          results.push(result)
        }
        if (i < ids.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 60))
        }
      }

      if (transientIds.length) {
        const sample = transientIds.slice(0, 5).join(', ')
        console.warn(
          `[DeskService] transient sync errors: ${transientIds.length}/${ids.length} (sample: ${sample})`
        )
      }

      await this.pruneTimeseriesIfNeeded()
      return results
    }

    const run = execute()
    DeskService.syncLocks.set(this.organizationId, run)
    try {
      return await run
    } finally {
      if (DeskService.syncLocks.get(this.organizationId) === run) {
        DeskService.syncLocks.delete(this.organizationId)
      }
    }
  }

  async syncDesk(deskId: string, transientIds?: string[]): Promise<DeskTwin | null> {
    try {
      return await this.getDeskSnapshotWithRetry(deskId)
    } catch (error) {
      if (isTransientNetworkError(error)) {
        if (transientIds) {
          transientIds.push(deskId)
        } else {
          const message = error instanceof Error ? error.message : 'Unknown error'
          const cause =
            error instanceof Error && error.cause ? ` (cause: ${String(error.cause)})` : ''
          console.warn(`[DeskService] transient sync error for ${deskId}: ${message}${cause}`)
        }
        return null
      }
      const message = error instanceof Error ? error.message : 'Unknown error'
      const cause = error instanceof Error && error.cause ? ` (cause: ${String(error.cause)})` : ''
      console.error(`[DeskService] failed to sync desk ${deskId}: ${message}${cause}`)
      try {
        return await this.store.markDeskOffline({
          organizationId: this.organizationId,
          deskId,
        })
      } catch (offlineError) {
        const offlineMessage =
          offlineError instanceof Error ? offlineError.message : 'Unknown error'
        console.error(`[DeskService] failed to mark desk ${deskId} offline: ${offlineMessage}`)
        return null
      }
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

  private async pruneTimeseriesIfNeeded() {
    const now = Date.now()
    if (now - this.lastPruneAt < 60 * 60 * 1000) {
      return
    }
    this.lastPruneAt = now
    try {
      await this.store.pruneTimeseriesForOrganization(this.organizationId, 7 * 24 * 60 * 60 * 1000)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.warn(`[DeskService] failed to prune timeseries (${message}).`)
    }
  }
}
