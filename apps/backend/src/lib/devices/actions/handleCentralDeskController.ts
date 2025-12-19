import type { Device } from '@/db/schema'
import { db } from '@/db/db'
import { device as deviceTable } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { and } from 'drizzle-orm'
import { Desks } from '@/lib/desks'
import { organization as organizationTable } from '@/db/schema'
import { MAX_HEIGHT_DEFAULT } from '@desk-manager/shared'

interface Params {
  device: Device
}

export const handleCentralDeskController = async (params: Params) => {
  const { device } = params

  const organization = await db.query.organization.findFirst({
    where: eq(organizationTable.id, device.organizationId),
  })

  if (!organization) {
    return false
  }

  const service = Desks.createDeskService(
    device.organizationId,
    Desks.resolveWifiBleUrl(organization.wifiBleBoxUrl)
  )
  const desks = await Desks.store.listTwinsByOrganization(organization.id)

  await Promise.all(
    desks.map(async (d) => {
      await service.sendMoveCommand({
        deskId: d.deskId,
        positionMm: MAX_HEIGHT_DEFAULT,
        source: 'cleaning',
      })
    })
  )

  await db
    .update(deviceTable)
    .set({
      lastSyncedAt: new Date(),
    })
    .where(
      and(eq(deviceTable.id, device.id), eq(deviceTable.organizationId, device.organizationId))
    )

  return true
}
