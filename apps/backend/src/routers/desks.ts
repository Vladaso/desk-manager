import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import type { ExtendedContext } from '@/types'
import { getActiveOrganization } from '@/lib/auth/organization'
import { db } from '@/db/db'
import {
  desk,
  deskAssignment,
  deskPreset,
  deskPresetSchedule,
  deskStateTimeseries,
  deskCommand,
  user as userTable,
  deskMetadata,
} from '@/db/schema'
import { count, eq, and, gte, lte, sql, inArray, desc } from 'drizzle-orm'
import {
  getReachableDeskIds,
  isPollerActive,
  setOrganizationStatus,
  setReachableDeskIds,
} from '@/lib/desks/polling-manager'
import { requiredRole } from '@/middleware/auth-middleware'
import { randomUUID } from 'node:crypto'
import { Desks } from '@/lib/desks'
import {
  assignDeskSchema,
  moveDeskSchema,
  presetScheduleSchema,
  presetSchema,
  unassignDeskSchema,
} from '@desk-manager/shared'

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

    const twinStore = Desks.store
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
    const role = user.role
    let visible = enriched
    if (role !== 'admin' && role !== 'cleaner') {
      visible = visible.filter((item) =>
        item.assignedTo.some((assignment) => assignment.id === user.id)
      )
    }
    return c.json({ desks: visible })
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

    const twin = await Desks.store.getShadow(deskId)
    if (!twin) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    // Enrich with metadata, commands, events, and assignments
    const metadata = await Desks.store.getMetadata(deskId)
    const [latestCommand] = await Desks.store.listLatestCommands([deskId])
    const [latestEvent] = await Desks.store.listLatestEvents([deskId])
    const assignmentRows = await Desks.store.listAssignmentsByDeskIds([deskId])

    const assignedTo = assignmentRows.map((row) => ({
      id: row.userId,
      name: row.userName,
      email: row.userEmail ?? undefined,
      role: row.role,
    }))

    const enriched = {
      ...twin,
      name: dbDesk.name,
      metadata: metadata ?? null,
      latestCommand: latestCommand ?? null,
      latestEvent: latestEvent ?? null,
      assignedTo,
    }

    return c.json(enriched)
  })
  .get('/:deskId/series', async (c) => {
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

    const from = c.req.query('from') ? new Date(c.req.query('from') as string) : undefined
    const to = c.req.query('to') ? new Date(c.req.query('to') as string) : undefined
    const limit = Number(c.req.query('limit') ?? 120)

    const rowsDesc = await db
      .select({
        occurredAt: deskStateTimeseries.occurredAt,
        positionMm: deskStateTimeseries.positionMm,
        speedMms: deskStateTimeseries.speedMms,
        isMoving: deskStateTimeseries.isMoving,
        status: deskStateTimeseries.status,
        isCollision: deskStateTimeseries.isCollision,
      })
      .from(deskStateTimeseries)
      .where(
        and(
          eq(deskStateTimeseries.deskId, deskId),
          from ? gte(deskStateTimeseries.occurredAt, from) : sql`true`,
          to ? lte(deskStateTimeseries.occurredAt, to) : sql`true`
        )
      )
      // Fetch latest samples first to keep response bounded, then reverse for chronological display.
      .orderBy(sql`${deskStateTimeseries.occurredAt} DESC`)
      .limit(Math.max(10, Math.min(limit, 500)))

    return c.json({ series: rowsDesc.reverse() })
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

    const metadata = await Desks.store.getMetadata(deskId)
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

    const commands = await Desks.store.listLatestCommands([deskId])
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

    const events = await Desks.store.listEventsForDesk(deskId, 10)
    return c.json({ events })
  })
  .post('/:deskId/sync', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const service = Desks.createDeskService(
      organization.id,
      Desks.resolveWifiBleUrl(organization.wifiBleBoxUrl)
    )
    const deskId = c.req.param('deskId')
    const twin = await service.syncDesk(deskId)
    return c.json(twin)
  })
  .post('/sync', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const service = Desks.createDeskService(
      organization.id,
      Desks.resolveWifiBleUrl(organization.wifiBleBoxUrl)
    )
    const desks = await service.syncAllDesks({ forceList: true })
    setReachableDeskIds(
      organization.id,
      desks.filter((deskItem) => deskItem.reported.online).map((deskItem) => deskItem.deskId)
    )
    await setOrganizationStatus(organization.id, 'connected', new Date())
    return c.json({ desks })
  })
  .post('/:deskId/move', zValidator('json', moveDeskSchema), async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization || !organization.wifiBleBoxUrl) {
      return c.json({ message: 'Organization WiFi2BLE endpoint unavailable' }, 400)
    }

    try {
      const service = Desks.createDeskService(
        organization.id,
        Desks.resolveWifiBleUrl(organization.wifiBleBoxUrl)
      )
      const deskId = c.req.param('deskId')
      const { positionMm, priority, idempotencyKey, holdSeconds, source } = c.req.valid('json')

      const reachable = getReachableDeskIds(organization.id)
      if (reachable && reachable.size && !reachable.has(deskId)) {
        return c.json({ message: 'Desk not reachable via WiFi2BLE gateway' }, 404)
      }
      const dbDesk = await db.query.desk.findFirst({
        where: eq(desk.id, deskId),
      })
      if (!dbDesk || dbDesk.organizationId !== organization.id) {
        return c.json({ message: 'Desk not found' }, 404)
      }

      const resolvedSource =
        user.role === 'admin' && source ? source : user.role === 'admin' ? 'admin' : 'employee'

      const result = await service.sendMoveCommand({
        deskId,
        positionMm,
        source: resolvedSource,
        requestedByUserId: user.id,
        priority,
        idempotencyKey,
        holdMs: user.role === 'admin' ? holdSeconds && holdSeconds * 1000 : undefined,
      })

      return c.json(result)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to send command'
      return c.json({ message }, 502)
    }
  })
  .post('/debug/reset', requiredRole('admin'), async (c) => {
    const user = c.get('user')
    const org = await getActiveOrganization(user.id)
    if (!org) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    // Soft reset: clear desks and related state for this org
    await db.execute(
      sql`DELETE FROM desk_preset_schedule USING desk WHERE desk_preset_schedule.desk_id = desk.id AND desk.organization_id = ${org.id}`
    )
    await db.execute(
      sql`DELETE FROM desk_preset USING desk WHERE desk_preset.desk_id = desk.id AND desk.organization_id = ${org.id}`
    )
    await db.execute(
      sql`DELETE FROM desk_assignment USING desk WHERE desk_assignment.desk_id = desk.id AND desk.organization_id = ${org.id}`
    )
    await db.execute(
      sql`DELETE FROM desk_shadow USING desk WHERE desk_shadow.desk_id = desk.id AND desk.organization_id = ${org.id}`
    )
    await db.execute(
      sql`DELETE FROM desk_state_timeseries USING desk WHERE desk_state_timeseries.desk_id = desk.id AND desk.organization_id = ${org.id}`
    )
    await db.execute(
      sql`DELETE FROM desk_command USING desk WHERE desk_command.desk_id = desk.id AND desk.organization_id = ${org.id}`
    )
    await db.execute(
      sql`DELETE FROM desk_event USING desk WHERE desk_event.desk_id = desk.id AND desk.organization_id = ${org.id}`
    )
    await db.delete(desk).where(eq(desk.organizationId, org.id))
    await db.execute(
      sql`DELETE FROM desk_state_timeseries WHERE desk_id NOT IN (SELECT id FROM desk)`
    )

    return c.json({
      message: 'Organization desks reset. Trigger a sync to ingest current devices.',
    })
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

    const assignments = await Desks.store.listAssignmentsByDeskIds([deskId])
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

      const { userId, email, role } = c.req.valid('json')
      let targetUser = null
      if (userId) {
        targetUser = await db.query.user.findFirst({
          where: eq(userTable.id, userId),
        })
      }
      if (!targetUser && email) {
        targetUser = await db.query.user.findFirst({
          where: eq(userTable.email, email),
        })
      }
      if (!targetUser) {
        return c.json({ message: 'User not found' }, 404)
      }

      const existing = await db.query.deskAssignment.findFirst({
        where: and(
          eq(deskAssignment.deskId, deskId),
          eq(deskAssignment.userId, targetUser.id),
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
        userId: targetUser.id,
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
  .get('/:deskId/presets', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }
    const deskId = c.req.param('deskId')
    const dbDesk = await db.query.desk.findFirst({ where: eq(desk.id, deskId) })
    if (!dbDesk || dbDesk.organizationId !== organization.id) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    const rows = await db.query.deskPreset.findMany({
      where: eq(deskPreset.deskId, deskId),
      orderBy: desc(deskPreset.createdAt),
    })

    // For non-admin/cleaner, show only their presets + global (null user)
    const filtered =
      user.role === 'admin' || user.role === 'cleaner'
        ? rows
        : rows.filter((row) => !row.userId || row.userId === user.id)

    return c.json({ presets: filtered })
  })
  .post('/:deskId/presets', zValidator('json', presetSchema), async (c) => {
    try {
      const user = c.get('user')
      const organization = await getActiveOrganization(user.id)
      if (!organization) {
        return c.json({ message: 'Organization not found' }, 404)
      }
      const deskId = c.req.param('deskId')
      const dbDesk = await db.query.desk.findFirst({ where: eq(desk.id, deskId) })
      if (!dbDesk || dbDesk.organizationId !== organization.id) {
        return c.json({ message: 'Desk not found' }, 404)
      }

      const { heightMm } = c.req.valid('json')

      // Check if there is already a preset for this desk with the same height
      const existingPreset = await db.query.deskPreset.findFirst({
        where: and(eq(deskPreset.deskId, deskId), eq(deskPreset.heightMm, heightMm)),
      })
      if (existingPreset) {
        return c.json({ message: 'Preset already exists' }, 400)
      }

      await db.insert(deskPreset).values({
        deskId,
        userId: user.id,
        heightMm,
      })

      return c.json({ message: 'Preset saved' })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save preset'
      return c.json({ message }, 500)
    }
  })
  .delete('/:deskId/presets/:presetId', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }
    const deskId = c.req.param('deskId')
    const presetId = c.req.param('presetId')

    const dbDesk = await db.query.desk.findFirst({ where: eq(desk.id, deskId) })
    if (!dbDesk || dbDesk.organizationId !== organization.id) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    const dbPreset = await db.query.deskPreset.findFirst({ where: eq(deskPreset.id, presetId) })
    if (!dbPreset || dbPreset.deskId !== deskId) {
      return c.json({ message: 'Preset not found' }, 404)
    }

    await db.delete(deskPreset).where(eq(deskPreset.id, presetId))
    return c.json({ message: 'Preset deleted' })
  })
  .get('/:deskId/preset-schedules', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }
    const deskId = c.req.param('deskId')
    const dbDesk = await db.query.desk.findFirst({ where: eq(desk.id, deskId) })
    if (!dbDesk || dbDesk.organizationId !== organization.id) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    const rows = await db
      .select({
        id: deskPresetSchedule.id,
        presetId: deskPresetSchedule.presetId,
        userId: deskPresetSchedule.userId,
        timeOfDay: deskPresetSchedule.timeOfDay,
        executeAt: deskPresetSchedule.executeAt,
        daysOfWeek: deskPresetSchedule.daysOfWeek,
        heightMm: deskPreset.heightMm,
      })
      .from(deskPresetSchedule)
      .innerJoin(deskPreset, eq(deskPresetSchedule.presetId, deskPreset.id))
      .where(eq(deskPresetSchedule.deskId, deskId))

    const schedules =
      user.role === 'admin' || user.role === 'cleaner'
        ? rows
        : rows.filter((row) => !row.userId || row.userId === user.id)
    const computeNextRun = (row: (typeof rows)[number]) => {
      if (row.executeAt) return row.executeAt
      if (!row.timeOfDay) return null
      const [hh, mm] = row.timeOfDay.split(':').map((v) => Number(v))
      const now = new Date()
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0)
      if (next.getTime() <= now.getTime()) {
        next.setDate(next.getDate() + 1)
      }
      return next
    }

    const schedulesWithExec = await Promise.all(
      schedules.map(async (s) => {
        const lastCmd = await db
          .select({ createdAt: deskCommand.createdAt })
          .from(deskCommand)
          .where(
            and(
              eq(deskCommand.deskId, deskId),
              eq(deskCommand.source, 'schedule'),
              sql`${deskCommand.idempotencyKey} LIKE ${`schedule:${s.id}:%`}`
            )
          )
          .orderBy(sql`${deskCommand.createdAt} DESC`)
          .limit(1)

        return {
          ...s,
          nextRunAt: computeNextRun(s),
          lastExecutedAt: lastCmd[0]?.createdAt ?? null,
        }
      })
    )

    return c.json({
      schedules: schedulesWithExec,
    })
  })
  .post('/:deskId/preset-schedules', zValidator('json', presetScheduleSchema), async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }
    const deskId = c.req.param('deskId')
    const dbDesk = await db.query.desk.findFirst({ where: eq(desk.id, deskId) })
    if (!dbDesk || dbDesk.organizationId !== organization.id) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    const { presetId, timeOfDay, daysOfWeek, executeAt } = c.req.valid('json')
    if (!timeOfDay && !executeAt) {
      return c.json({ message: 'Provide timeOfDay or executeAt' }, 400)
    }
    const preset = await db.query.deskPreset.findFirst({
      where: eq(deskPreset.id, presetId),
    })
    if (!preset || preset.deskId !== deskId) {
      return c.json({ message: 'Preset not found for desk' }, 404)
    }

    if (
      !(user.role === 'admin' || user.role === 'cleaner') &&
      preset.userId &&
      preset.userId !== user.id
    ) {
      return c.json({ message: 'Forbidden' }, 403)
    }

    const now = new Date()
    await db.insert(deskPresetSchedule).values({
      id: randomUUID(),
      deskId,
      presetId,
      userId: user.role === 'admin' || user.role === 'cleaner' ? null : user.id,
      timeOfDay: timeOfDay ?? null,
      executeAt: executeAt ? new Date(executeAt) : null,
      daysOfWeek: daysOfWeek?.join(','),
      createdAt: now,
      updatedAt: now,
    })

    return c.json({ message: 'Schedule saved' })
  })
  .delete('/:deskId/preset-schedules/:scheduleId', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const deskId = c.req.param('deskId')
    const scheduleId = c.req.param('scheduleId')
    const schedule = await db.query.deskPresetSchedule.findFirst({
      where: eq(deskPresetSchedule.id, scheduleId),
    })
    if (!schedule || schedule.deskId !== deskId) {
      return c.json({ message: 'Schedule not found' }, 404)
    }

    const deskRecord = await db.query.desk.findFirst({
      where: eq(desk.id, deskId),
    })
    if (!deskRecord || deskRecord.organizationId !== organization.id) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    if (
      !(user.role === 'admin' || user.role === 'cleaner') &&
      schedule.userId &&
      schedule.userId !== user.id
    ) {
      return c.json({ message: 'Forbidden' }, 403)
    }

    await db.delete(deskPresetSchedule).where(eq(deskPresetSchedule.id, scheduleId))
    return c.json({ message: 'Schedule removed' })
  })

  // Cleaner/admin bulk move for cleaning mode
  .post(
    '/cleaning/move-all',
    zValidator('json', moveDeskSchema.pick({ positionMm: true, source: true })),
    async (c) => {
      const user = c.get('user')
      if (!(user.role === 'cleaner' || user.role === 'admin')) {
        return c.json({ message: 'Forbidden' }, 403)
      }
      const organization = await getActiveOrganization(user.id)
      if (!organization || !organization.wifiBleBoxUrl) {
        return c.json({ message: 'Organization WiFi2BLE endpoint unavailable' }, 400)
      }
      const { positionMm, source } = c.req.valid('json')
      const effectiveSource = user.role === 'admin' ? (source ?? 'admin') : 'cleaning'
      const service = Desks.createDeskService(
        organization.id,
        Desks.resolveWifiBleUrl(organization.wifiBleBoxUrl)
      )
      const desks = await Desks.store.listTwinsByOrganization(organization.id)
      const reachable = getReachableDeskIds(organization.id)
      const reachableList =
        reachable && reachable.size
          ? desks.filter((deskItem) => reachable.has(deskItem.deskId))
          : desks

      const results = await Promise.all(
        reachableList.map(async (d) => {
          try {
            await service.sendMoveCommand({
              deskId: d.deskId,
              positionMm,
              source: effectiveSource,
              requestedByUserId: user.id,
            })
            return { deskId: d.deskId, status: 'ok' as const }
          } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed'
            return { deskId: d.deskId, status: 'error' as const, message }
          }
        })
      )

      return c.json({ message: 'Bulk move dispatched', results })
    }
  )
