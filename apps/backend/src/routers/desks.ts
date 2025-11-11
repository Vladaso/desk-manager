import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import type { ExtendedContext } from '@/types'
import { getActiveOrganization } from '@/lib/auth/organization'
import { WiFi2BleClient } from '@/lib/desks/wifi2ble-client'
import { DeskService } from '@/lib/desks/desk-service'
import { DeskTwinStore } from '@/lib/desks/twin-store'
import { db } from '@/db/db'
import { desk } from '@/db/schema'
import { count, eq } from 'drizzle-orm'
import { isPollerActive, setOrganizationStatus } from '@/lib/desks/polling-manager'

const moveDeskSchema = z.object({
  positionMm: z.number().int().min(500).max(1400),
  priority: z.number().int().min(1).max(1000).optional(),
  idempotencyKey: z.string().max(128).optional(),
})

const store = new DeskTwinStore()

const createDeskService = (organizationId: string, wifiBleBoxUrl: string) => {
  const apiKey = process.env.WIFI2BLE_BOX_API_KEY
  if (!apiKey) {
    throw new Error('WIFI2BLE_BOX_API_KEY is not configured')
  }
  const client = new WiFi2BleClient(wifiBleBoxUrl, apiKey)
  return new DeskService(organizationId, client, store)
}

export const desksRouter = new Hono<ExtendedContext>()
  .get('/status', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ configured: false, reason: 'no_organization' })
    }

    const [{ total }] = await db
      .select({ total: count() })
      .from(desk)
      .where(eq(desk.organizationId, organization.id))
    const deskCount = Number(total ?? 0)

    return c.json({
      configured: Boolean(organization.wifiBleBoxUrl),
      wifiBleBoxUrl: organization.wifiBleBoxUrl,
      lastSyncedAt: organization.wifiBleLastSyncedAt,
      status: organization.wifiBleStatus ?? 'not_configured',
      polling: organization.wifiBleBoxUrl ? isPollerActive(organization.id) : false,
      deskCount,
      pollIntervalSeconds: organization.pollIntervalSeconds ?? 5,
    })
  })
  .get('/', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const twinStore = store
    const desks = await twinStore.listTwinsByOrganization(organization.id)
    const deskIds = desks.map((d) => d.deskId)
    const metadataRows = await twinStore.listMetadataByDeskIds(deskIds)
    const metadataMap = new Map(metadataRows.map((row) => [row.deskId, row]))
    const commandRows = await twinStore.listLatestCommands(deskIds)
    const commandMap = new Map(commandRows.map((row) => [row.deskId, row]))
    const eventRows = await twinStore.listLatestEvents(deskIds)
    const eventMap = new Map(eventRows.map((row) => [row.deskId, row]))
    const enriched = desks.map((deskItem) => ({
      ...deskItem,
      metadata: metadataMap.get(deskItem.deskId) ?? null,
      latestCommand: commandMap.get(deskItem.deskId) ?? null,
      latestEvent: eventMap.get(deskItem.deskId) ?? null,
    }))
    return c.json({ desks: enriched })
  })
  .get('/:deskId', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)

    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const deskId = c.req.param('deskId')
    const dbDesk = await db.query.desk.findFirst({
      where: eq(desk.id, deskId),
    })
    if (!dbDesk || dbDesk.organizationId !== organization.id) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    const twin = await store.getShadow(deskId)
    if (!twin) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    return c.json(twin)
  })
  .get('/:deskId/metadata', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const deskId = c.req.param('deskId')
    const dbDesk = await db.query.desk.findFirst({
      where: eq(desk.id, deskId),
    })
    if (!dbDesk || dbDesk.organizationId !== organization.id) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    const metadata = await store.getMetadata(deskId)
    if (!metadata) {
      return c.json({ message: 'Metadata not found' }, 404)
    }

    return c.json(metadata)
  })
  .get('/:deskId/commands', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const deskId = c.req.param('deskId')
    const dbDesk = await db.query.desk.findFirst({
      where: eq(desk.id, deskId),
    })
    if (!dbDesk || dbDesk.organizationId !== organization.id) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    const commands = await store.listLatestCommands([deskId])
    return c.json({ commands })
  })
  .get('/:deskId/events', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const deskId = c.req.param('deskId')
    const dbDesk = await db.query.desk.findFirst({
      where: eq(desk.id, deskId),
    })
    if (!dbDesk || dbDesk.organizationId !== organization.id) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    const events = await store.listEventsForDesk(deskId, 10)
    return c.json({ events })
  })
  .post('/:deskId/sync', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization || !organization.wifiBleBoxUrl) {
      return c.json({ message: 'Organization WiFi2BLE endpoint unavailable' }, 400)
    }

    const service = createDeskService(organization.id, organization.wifiBleBoxUrl)
    const deskId = c.req.param('deskId')
    const twin = await service.syncDesk(deskId)
    return c.json(twin)
  })
  .post('/sync', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization || !organization.wifiBleBoxUrl) {
      return c.json({ message: 'Organization WiFi2BLE endpoint unavailable' }, 400)
    }

    const service = createDeskService(organization.id, organization.wifiBleBoxUrl)
    const desks = await service.syncAllDesks()
    await setOrganizationStatus(organization.id, 'connected', new Date())
    return c.json({ desks })
  })
  .post('/:deskId/move', zValidator('json', moveDeskSchema), async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization || !organization.wifiBleBoxUrl) {
      return c.json({ message: 'Organization WiFi2BLE endpoint unavailable' }, 400)
    }

    const service = createDeskService(organization.id, organization.wifiBleBoxUrl)
    const deskId = c.req.param('deskId')
    const { positionMm, priority, idempotencyKey } = c.req.valid('json')

    const result = await service.sendMoveCommand({
      deskId,
      positionMm,
      source: user.role === 'admin' ? 'admin' : 'user',
      requestedByUserId: user.id,
      priority,
      idempotencyKey,
    })

    return c.json(result)
  })
