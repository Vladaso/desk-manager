import { db } from '@/db/db'
import type { Device } from '@/db/schema'
import { officeStatsSnapshot as officeStatsSnapshotTable, device as deviceTable } from '@/db/schema'
import { organization as organizationTable } from '@/db/schema'
import { and, eq } from 'drizzle-orm'

interface Params {
  device: Device
  temperature: number
  humidity: number
  lightLevel: number
}

export const handleOfficeEnvMonitor = async (params: Params) => {
  const { device, temperature, humidity, lightLevel } = params

  const organization = await db.query.organization.findFirst({
    where: eq(organizationTable.id, device.organizationId),
  })
  if (!organization) {
    return false
  }

  await db.insert(officeStatsSnapshotTable).values({
    emittingDeviceId: device.id,
    organizationId: organization.id,
    temperature,
    humidity,
    lightLevel,
  })

  await db
    .update(deviceTable)
    .set({
      lastSyncedAt: new Date(),
    })
    .where(and(eq(deviceTable.id, device.id), eq(deviceTable.organizationId, organization.id)))

  return true
}
