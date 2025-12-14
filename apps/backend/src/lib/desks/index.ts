import { WiFi2BleClient } from '../api/wifi2ble-client'
import { DeskService } from './desk-service'
import { DeskTwinStore } from './twin-store'

const store = new DeskTwinStore()

const createDeskService = (organizationId: string, wifiBleBoxUrl: string) => {
  const apiKey = process.env.WIFI2BLE_BOX_API_KEY
  if (!apiKey) {
    throw new Error('WIFI2BLE_BOX_API_KEY is not configured')
  }
  const client = new WiFi2BleClient(wifiBleBoxUrl, apiKey)
  return new DeskService(organizationId, client, store)
}

const resolveWifiBleUrl = (orgUrl?: string | null) => {
  if (orgUrl) return orgUrl
  return process.env.WIFI2BLE_BASE_URL || 'http://localhost:5000'
}

export const Desks = {
  store,
  createDeskService,
  resolveWifiBleUrl,
}
