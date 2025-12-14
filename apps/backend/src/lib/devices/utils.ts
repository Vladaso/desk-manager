import type { DeviceType } from '@/db/schema'

const deviceTypeMap: Record<string, DeviceType> = {
  CTRL: 'central-controller',
  MNTR: 'office-monitor',
}

export const getDeviceType = (serialNumber: string): DeviceType | null => {
  const type = serialNumber.slice(0, 4).toUpperCase()
  return deviceTypeMap[type] ?? null
}
