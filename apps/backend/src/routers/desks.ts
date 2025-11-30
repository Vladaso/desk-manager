import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import type { ExtendedContext } from '@/types'
import { getActiveOrganization } from '@/lib/auth/organization'
import { WiFi2BleClient } from '@/lib/desks/wifi2ble-client'
import { DeskService } from '@/lib/desks/desk-service'
import { DeskTwinStore } from '@/lib/desks/twin-store'
import { db } from '@/db/db'
import { desk, deskAssignment, member, user as userTable } from '@/db/schema'
import { count, eq, and } from 'drizzle-orm'
import { isPollerActive, setOrganizationStatus } from '@/lib/desks/polling-manager'
import { requiredRole } from '@/middleware/auth-middleware'
import { randomUUID } from 'node:crypto'

const moveDeskSchema = z.object({
  positionMm: z.number().int().min(500).max(1400),
  priority: z.number().int().min(1).max(1000).optional(),
  idempotencyKey: z.string().max(128).optional(),
})

const assignDeskSchema = z.object({
  userId: z.string().min(1),
  role: z.string().min(1).max(64).optional(),
})

const unassignDeskSchema = z.object({
  userId: z.string().min(1),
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
    const assignmentRows = await twinStore.listAssignmentsByDeskIds(deskIds)
    const assignmentMap = new Map<
      string,
      Array<{ id: string; name: string; email?: string; role?: string }>
    >()
    assignmentRows.forEach((row) => {
      const entries = assignmentMap.get(row.deskId) ?? []
      entries.push({
        id: row.userId,
        name: row.userName,
        email: row.userEmail ?? undefined,
        role: row.role,
      })
      assignmentMap.set(row.deskId, entries)
    })
    const enriched = desks.map((deskItem) => ({
      ...deskItem,
      metadata: metadataMap.get(deskItem.deskId) ?? null,
      latestCommand: commandMap.get(deskItem.deskId) ?? null,
      latestEvent: eventMap.get(deskItem.deskId) ?? null,
      assignedTo: assignmentMap.get(deskItem.deskId) ?? [],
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
  .get('/:deskId/assignments', requiredRole('admin'), async (c) => {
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

    const assignments = await store.listAssignmentsByDeskIds([deskId])
    return c.json({
      assignments: assignments.map((assignment) => ({
        id: assignment.userId,
        name: assignment.userName,
        email: assignment.userEmail,
        role: assignment.role,
      })),
    })
  })
  .post(
    '/:deskId/assign',
    requiredRole('admin'),
    zValidator('json', assignDeskSchema),
    async (c) => {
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

      const { userId, role } = c.req.valid('json')
      const memberRecord = await db.query.member.findFirst({
        where: and(eq(member.userId, userId), eq(member.organizationId, organization.id)),
      })
      if (!memberRecord) {
        return c.json({ message: 'User is not part of this organization' }, 404)
      }

      const existing = await db.query.deskAssignment.findFirst({
        where: and(
          eq(deskAssignment.deskId, deskId),
          eq(deskAssignment.userId, userId),
          eq(deskAssignment.status, 'active')
        ),
      })

      if (existing) {
        return c.json({ message: 'User already assigned to this desk' })
      }

      const now = new Date()
      await db.insert(deskAssignment).values({
        id: randomUUID(),
        deskId,
        userId,
        role: role ?? 'member',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      })

      return c.json({ message: 'User assigned to desk' })
    }
  )
  .post(
    '/:deskId/unassign',
    requiredRole('admin'),
    zValidator('json', unassignDeskSchema),
    async (c) => {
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

      const { userId } = c.req.valid('json')
      const now = new Date()
      const result = await db
        .update(deskAssignment)
        .set({
          status: 'released',
          releasedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(deskAssignment.deskId, deskId),
            eq(deskAssignment.userId, userId),
            eq(deskAssignment.status, 'active')
          )
        )
        .returning()

      if (!result.length) {
        return c.json({ message: 'Assignment not found' }, 404)
      }

      return c.json({ message: 'User unassigned from desk' })
    }
  )
