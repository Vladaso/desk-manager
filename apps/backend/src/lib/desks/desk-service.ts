import type { DeskDesiredState, DeskTwin } from './types'
import { WiFi2BleClient } from './wifi2ble-client'
import { DeskTwinStore } from './twin-store'

type MoveCommandParams = {
  deskId: string
  positionMm: number
  source: DeskDesiredState['source']
  requestedByUserId?: string
  priority?: number
  idempotencyKey?: string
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
    const desiredState: DeskDesiredState = {
      positionMm,
      source,
      priority: priority ?? 100,
      requestedAt: new Date(),
      idempotencyKey,
      startedAt: new Date(),
    }

    const commandId = await this.store.createCommand({
      deskId,
      source,
      payload: { position_mm: positionMm },
      priority,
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
