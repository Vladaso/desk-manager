import { DeskService } from './desk-service'
import { DeskTwinStore } from './twin-store'

type CompletionOptions = {
  toleranceMm?: number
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
    const isStationary = Math.abs(shadow.reported.speedMms) === 0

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
      return
    }

    const normalizeDate = (input?: Date | string) => {
      if (!input) return undefined
      return input instanceof Date ? input : new Date(input)
    }

    const startedAt = normalizeDate(shadow.desired.startedAt ?? shadow.desired.requestedAt)
    if (startedAt && Date.now() - startedAt.getTime() > 90_000) {
      await this.store.updateCommandStatus(shadow.desired.commandId, 'failed', {
        errorCode: 'timeout',
        errorMessage: 'Command timed out before reaching target',
      })
      return
    }

    if (distance > tolerance) {
      await this.service.reassertTarget(deskId, shadow.desired.positionMm)
      await this.store.updateDesired(deskId, { lastAssertAt: new Date() })
    }
  }
}
