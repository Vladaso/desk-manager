import { DeskService } from './desk-service'
import { DeskTwinStore } from './twin-store'

type CompletionOptions = {
  toleranceMm?: number
}

const MAX_COMMAND_AGE_MS = 5 * 60_000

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
    // Some devices report a tiny non-zero speed even when “parked”; accept a small threshold.
    const isStationary = Math.abs(shadow.reported.speedMms) < 1
    const holdUntil = normalizeDate(shadow.desired.holdUntil)
    const startedAt = normalizeDate(shadow.desired.startedAt ?? shadow.desired.requestedAt)

    // Clear out very old commands to avoid perpetual “running” rows.
    if (startedAt && Date.now() - startedAt.getTime() > MAX_COMMAND_AGE_MS) {
      await this.store.updateCommandStatus(shadow.desired.commandId, 'failed', {
        errorCode: 'stale_timeout',
        errorMessage: 'Command stale; clearing desired state',
      })
      await this.store.setDesiredState(deskId, {
        ...shadow.desired,
        commandId: undefined,
      })
      return
    }

    // Treat “close enough” as success even if speed is slightly non-zero to avoid perpetual “running”.
    if (distance <= tolerance && isStationary) {
      await this.store.updateCommandStatus(shadow.desired.commandId, 'succeeded')
      await this.store.setDesiredState(deskId, {
        ...shadow.desired,
        positionMm: shadow.desired.positionMm,
        commandId: undefined,
      })
      return
    }

    if (shadow.reported.status === 'Collision') {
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

    // Only consider “overridden_by_local” if we are still away from target.
    if (holdUntil && Date.now() > holdUntil.getTime() && distance > tolerance) {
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

    if (startedAt && Date.now() - startedAt.getTime() > 120_000) {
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

    if (distance > tolerance) {
      await this.service.reassertTarget(deskId, shadow.desired.positionMm)
      await this.store.updateDesired(deskId, { lastAssertAt: new Date() })
    }
  }
}
