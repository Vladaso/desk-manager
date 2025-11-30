import { Wifi2BleClient } from '@/api/wifi2ble-box-client'
import type { DeskMoveCommand } from './types'

export class DeskService {
  private readonly client: Wifi2BleClient

  constructor(wifiBleBoxUrl: string) {
    if (!process.env.WIFI2BLE_BOX_API_KEY) {
      throw new Error('WIFI2BLE_BOX_API_KEY is not configured')
    }

    this.client = new Wifi2BleClient({
      apiKey: process.env.WIFI2BLE_BOX_API_KEY,
      baseURL: wifiBleBoxUrl,
    })
  }

  async getDesk(deskId: string) {
    const desk = await this.client.getDesk(deskId)
    return desk
  }

  async sendMoveCommand({ deskId, positionMm }: DeskMoveCommand) {}
}
