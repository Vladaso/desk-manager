import { Hono } from 'hono'
import type { ExtendedContext } from '@/types'
import { getActiveOrganization } from '@/lib/auth/organization'
import { db } from '@/db/db'
import { device as deviceTable } from '@/db/schema'
import { and, eq } from 'drizzle-orm'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { addDeviceSchema } from '@desk-manager/shared'
import { getDeviceType } from '@/lib/devices/utils'

export const devicesRouter = new Hono<ExtendedContext>()
  .get('/', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)

    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const devices = await db
      .select()
      .from(deviceTable)
      .where(eq(deviceTable.organizationId, organization.id))

    return c.json(devices)
  })
  .get('/:deviceId', zValidator('param', z.object({ deviceId: z.string() })), async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)

    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const deviceId = c.req.param('deviceId')
    const device = await db.query.device.findFirst({
      where: eq(deviceTable.id, deviceId),
    })

    return c.json(device)
  })
  .post('/', zValidator('json', addDeviceSchema), async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)

    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const { name, serialNumber } = c.req.valid('json')
    const existingDevice = await db.query.device.findFirst({
      where: and(
        eq(deviceTable.serialNumber, serialNumber),
        eq(deviceTable.organizationId, organization.id)
      ),
    })

    if (existingDevice) {
      return c.json({ message: 'Device already exists' }, 400)
    }

    const deviceType = getDeviceType(serialNumber)
    if (!deviceType) {
      return c.json({ message: 'Invalid serial number' }, 400)
    }

    await db.insert(deviceTable).values({
      name,
      serialNumber,
      type: deviceType,
      organizationId: organization.id,
    })

    return c.json({ message: 'Device registered' })
  })
  .delete('/:deviceId', zValidator('param', z.object({ deviceId: z.string() })), async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)

    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const deviceId = c.req.param('deviceId')
    const device = await db.query.device.findFirst({
      where: and(eq(deviceTable.id, deviceId), eq(deviceTable.organizationId, organization.id)),
    })

    if (!device) {
      return c.json({ message: 'Device not found' }, 404)
    }

    await db
      .delete(deviceTable)
      .where(and(eq(deviceTable.id, deviceId), eq(deviceTable.organizationId, organization.id)))

    return c.json({ message: 'Device deleted' })
  })
