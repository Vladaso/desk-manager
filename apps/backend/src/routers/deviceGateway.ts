import { baseDevicePayloadSchema } from '@desk-manager/shared'
import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import { device as deviceTable } from '@/db/schema'
import { db } from '@/db/db'
import { eq } from 'drizzle-orm'
import { getDeviceType } from '@/lib/devices/utils'
import { handleCentralDeskController } from '@/lib/devices/actions/handleCentralDeskController'
import { handleOfficeEnvMonitor } from '@/lib/devices/actions/handleOfficeEnvMonitor'

export const deviceGatewayRouter = new Hono().post(
  '/',
  zValidator('json', baseDevicePayloadSchema),
  async (c) => {
    const { serial, ...payload } = c.req.valid('json')

    const device = await db.query.device.findFirst({
      where: eq(deviceTable.serialNumber, serial),
    })

    if (!device) {
      return c.json({ message: 'Device not found' }, 404)
    }

    const deviceType = getDeviceType(device.serialNumber)
    if (!deviceType) {
      return c.json({ message: 'Invalid serial number' }, 400)
    }

    setImmediate(async () => {
      try {
        switch (deviceType) {
          case 'central-controller':
            await handleCentralDeskController({ device })
            break
          case 'office-monitor':
            await handleOfficeEnvMonitor({
              device,
              temperature: payload.temp,
              humidity: payload.hum,
              lightLevel: payload.light,
            })
            break
          default:
            return c.json({ message: 'Invalid device type' }, 400)
        }
      } catch (error) {
        console.error(error)
      }
    })

    return c.json({ message: 'Payload processed' })
  }
)
