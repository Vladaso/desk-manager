import type { DeskCommandSource, DeskDesiredState, DeskTwin } from './types'
import { WiFi2BleClient } from './wifi2ble-client'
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
  user: 70,
  schedule: 50,
  system: 30,
}

const HOLD_WINDOW_MS_BY_SOURCE: Record<DeskCommandSource, number> = {
  // Give admin and cleaning commands a longer “lock” so simulator/user noise cannot override immediately.
  admin: 180_000,
  cleaning: 120_000,
  user: 90_000,
  schedule: 60_000,
  system: 30_000,
}

export class DeskService {
  constructor(
    private readonly organizationId: string,
    private readonly client: WiFi2BleClient,
    private readonly store = new DeskTwinStore()
  ) {}

  async syncAllDesks(): Promise<DeskTwin[]> {
    const ids = await this.client.listDeskIds()
    const results = await Promise.all(ids.map((id) => this.syncDesk(id)))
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
      return null
    }
  }

  async sendMoveCommand(params: MoveCommandParams) {
    const { deskId, positionMm, source, requestedByUserId, priority, idempotencyKey } = params
    const resolvedPriority = priority ?? PRIORITY_BY_SOURCE[source] ?? 50

    // Basic arbitration: supersede lower/equal priority, reject if higher-priority command is active
    const existingShadow = await this.store.getShadow(deskId)
    const activeDesired = existingShadow?.desired
    if (activeDesired?.commandId) {
      const activePriority = activeDesired.priority ?? resolvedPriority
      if (activePriority > resolvedPriority) {
        // Record an explicit failed command so the UI can surface the conflict,
        // but do not change the active higher-priority command.
        const commandId = await this.store.createCommand({
          deskId,
          source,
          payload: { position_mm: positionMm },
          priority: resolvedPriority,
          requestedByUserId,
          idempotencyKey,
        })
        await this.store.updateCommandStatus(commandId, 'failed', {
          errorCode: 'higher_priority_active',
          errorMessage: 'Desk has an active higher-priority command',
        })
        return { commandId, skipped: true as const }
      }
      // supersede the active command
      await this.store.updateCommandStatus(activeDesired.commandId, 'canceled', {
        errorCode: 'superseded',
        errorMessage: 'Superseded by higher or equal priority command',
      })
    }

    const now = new Date()
    const holdWindowMs =
      params.holdMs && params.holdMs > 0
        ? Math.min(params.holdMs, 10 * 60_000) // cap at 10 minutes
        : (HOLD_WINDOW_MS_BY_SOURCE[source] ?? 30_000)
    const desiredState: DeskDesiredState = {
      positionMm,
      source,
      priority: resolvedPriority,
      requestedAt: now,
      idempotencyKey,
      startedAt: now,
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
        skipped: false as const,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      await this.store.updateCommandStatus(commandId, 'failed', {
        errorMessage: message,
      })
      throw error
    }
  }

  async reassertTarget(deskId: string, positionMm: number) {
    await this.client.updateDeskState(deskId, { position_mm: positionMm })
  }
}
