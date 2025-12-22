import type { DeskService } from './desk-service'
import { DeskTwinStore } from './twin-store'

type CompletionOptions = {
  toleranceMm?: number
}

const MAX_COMMAND_AGE_MS = 30_000
const REASSERT_INTERVAL_MS = 2_000

const normalizeDate = (input?: Date | string) => {
  if (!input) return undefined
  return input instanceof Date ? input : new Date(input)
}

export class CommandOrchestrator {
  constructor(
    private readonly service: DeskService,
    private readonly store = new DeskTwinStore()
  ) {}

  async queueMoveCommand(params: Parameters<DeskService['sendMoveCommand']>[0]) {
    return this.service.sendMoveCommand(params)
  }

  async reconcileCommandState(deskId: string, options: CompletionOptions = {}) {
    const shadow = await this.store.getShadow(deskId)
    if (!shadow?.desired?.commandId || !shadow.desired.positionMm) {
      return
    }

    const tolerance = options.toleranceMm ?? 5
    const distance = Math.abs(shadow.reported.positionMm - shadow.desired.positionMm)
    const holdUntil = normalizeDate(shadow.desired.holdUntil)
    const startedAt = normalizeDate(shadow.desired.startedAt ?? shadow.desired.requestedAt)
    const ageMs = startedAt ? Date.now() - startedAt.getTime() : 0
    const nowMs = Date.now()
    const holdWindowActive = holdUntil ? nowMs <= holdUntil.getTime() : false

    // Treat "close enough" as success once the hold window ends.
    if (distance <= tolerance && !holdWindowActive) {
      await this.store.updateCommandStatus(shadow.desired.commandId, 'succeeded')
      await this.store.setDesiredState(deskId, {
        ...shadow.desired,
        positionMm: shadow.desired.positionMm,
        commandId: undefined,
      })
      return
    }

    const lastAssertAt = normalizeDate(shadow.desired.lastAssertAt)

    const reportedFlags = shadow.reported.flags ?? {}
    const movingUp = shadow.desired.positionMm > shadow.reported.positionMm
    const movingDown = shadow.desired.positionMm < shadow.reported.positionMm
    const blockedByFlags =
      reportedFlags.isPositionLost ||
      reportedFlags.isAntiCollision ||
      (reportedFlags.isOverloadProtectionUp && movingUp) ||
      (reportedFlags.isOverloadProtectionDown && movingDown)

    if (holdWindowActive && shadow.reported.online && !blockedByFlags) {
      const elapsedSinceAssert = lastAssertAt ? nowMs - lastAssertAt.getTime() : Infinity
      if (elapsedSinceAssert >= REASSERT_INTERVAL_MS) {
        try {
          await this.service.reassertTarget(deskId, shadow.desired.positionMm)
          await this.store.updateDesired(deskId, { lastAssertAt: new Date(nowMs) })
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Reassert failed'
          await this.store.updateCommandStatus(shadow.desired.commandId, 'failed', {
            errorCode: 'reassert_failed',
            errorMessage: message,
          })
          await this.store.setDesiredState(deskId, {
            ...shadow.desired,
            commandId: undefined,
          })
          return
        }
      }
    }

    if (shadow.reported.status === 'Collision' || reportedFlags.isAntiCollision) {
      if (holdWindowActive) {
        return
      }
      await this.store.updateCommandStatus(shadow.desired.commandId, 'failed', {
        errorCode: 'collision',
        errorMessage: 'Desk reported collision during movement',
      })
      await this.store.setDesiredState(deskId, {
        ...shadow.desired,
        commandId: undefined,
      })
      return
    }

    // Only consider "overridden_by_local" if we are still away from target.
    if (holdUntil && nowMs > holdUntil.getTime() && distance > tolerance) {
      await this.store.updateCommandStatus(shadow.desired.commandId, 'failed', {
        errorCode: 'overridden_by_local',
        errorMessage: 'Command hold window expired before reaching target',
      })
      await this.store.setDesiredState(deskId, {
        ...shadow.desired,
        commandId: undefined,
      })
      return
    }

    // Hard timeout only applies when no hold window is set.
    if (!holdUntil && ageMs > MAX_COMMAND_AGE_MS) {
      await this.store.updateCommandStatus(shadow.desired.commandId, 'failed', {
        errorCode: 'timeout',
        errorMessage: 'Command timed out before reaching target',
      })
      await this.store.setDesiredState(deskId, {
        ...shadow.desired,
        commandId: undefined,
      })
      return
    }

    // No further action needed this cycle.
  }
}
