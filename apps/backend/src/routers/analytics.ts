import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import type { ExtendedContext } from '@/types'
import { getActiveOrganization } from '@/lib/auth/organization'
import { db } from '@/db/db'
import {
  desk,
  deskAssignment,
  deskStateTimeseries,
  deskCommand,
  deskMetadata,
  officeStatsSnapshot,
} from '@/db/schema'
import { count, eq, and, gte, sql, inArray } from 'drizzle-orm'
import { requiredRole } from '@/middleware/auth-middleware'
import {
  getEnvironmentAnalyticsSchema,
  getDeskSummaryAnalyticsSchema,
  getSitStandAnalyticsSchema,
  MIN_HEIGHT_DEFAULT,
  MAX_HEIGHT_DEFAULT,
} from '@desk-manager/shared'
import { z } from 'zod'

// Helper functions
function getWeekStart(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  d.setDate(diff)
  d.setHours(0, 0, 0, 0)
  return d
}

function getLocalDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getDayOfWeek(date: Date): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return days[date.getDay()]
}

export const analyticsRouter = new Hono<ExtendedContext>()
  // ENVIRONMENT ANALYTICS - Office environment data (temperature, humidity, light)
  .get('/environment', zValidator('query', getEnvironmentAnalyticsSchema), async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const { hours } = c.req.valid('query')
    const lookbackHours = Number(hours ?? 24)
    const since = new Date(Date.now() - Math.max(1, lookbackHours) * 60 * 60 * 1000)

    const bucketMinutes =
      lookbackHours <= 6 ? 5 : lookbackHours <= 24 ? 15 : lookbackHours <= 72 ? 30 : 60

    const bucketExpr = sql<string>`
      to_timestamp(
        floor(extract(epoch from ${officeStatsSnapshot.createdAt}) / ${bucketMinutes * 60}) * ${bucketMinutes * 60}
      )
    `.as('bucket')

    const rows = await db
      .select({
        bucket: bucketExpr,
        temperature: sql<number>`avg(${officeStatsSnapshot.temperature})`,
        humidity: sql<number>`avg(${officeStatsSnapshot.humidity})`,
        light: sql<number>`avg(${officeStatsSnapshot.lightLevel})`,
        samples: count().as('samples'),
      })
      .from(officeStatsSnapshot)
      .where(
        and(
          eq(officeStatsSnapshot.organizationId, organization.id),
          gte(officeStatsSnapshot.createdAt, since)
        )
      )
      .groupBy(bucketExpr)
      .orderBy(sql`${bucketExpr} asc`)

    const series = rows.map((r) => ({
      at: new Date(r.bucket as unknown as string).toISOString(),
      temperature: r.temperature ?? null,
      humidity: r.humidity ?? null,
      light: r.light ?? null,
      samples: Number(r.samples ?? 0),
    }))

    return c.json({ since, bucketMinutes, series })
  })

  // DESK ANALYTICS - Per-desk sit/stand analytics for mobile
  .get(
    '/desk/:deskId',
    zValidator('query', z.object({ days: z.coerce.number().optional() })),
    async (c) => {
      const user = c.get('user')
      const organization = await getActiveOrganization(user.id)
      if (!organization) {
        return c.json({ message: 'Organization not found' }, 404)
      }

      const deskId = c.req.param('deskId')
      const { days } = c.req.valid('query')
      const lookbackDays = Number(days ?? 7)
      const since = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000)

      // Verify user has access to this desk
      const assignment = await db.query.deskAssignment.findFirst({
        where: and(
          eq(deskAssignment.deskId, deskId),
          eq(deskAssignment.userId, user.id),
          eq(deskAssignment.status, 'active')
        ),
      })

      // Allow admins to view any desk
      if (!assignment && user.role !== 'admin') {
        return c.json({ message: 'Desk not found or not assigned to user' }, 404)
      }

      // Verify desk belongs to organization
      const deskRecord = await db.query.desk.findFirst({
        where: and(eq(desk.id, deskId), eq(desk.organizationId, organization.id)),
      })

      if (!deskRecord) {
        return c.json({ message: 'Desk not found' }, 404)
      }

      // Get desk metadata for threshold
      const metadata = await db.query.deskMetadata.findFirst({
        where: eq(deskMetadata.deskId, deskId),
      })

      const min = metadata?.minHeightMm ?? MIN_HEIGHT_DEFAULT
      const max = metadata?.maxHeightMm ?? MAX_HEIGHT_DEFAULT
      const threshold = metadata?.sitStandThresholdMm ?? Math.round((min + max) / 2)

      // Calculate week boundaries
      const now = new Date()
      const currentWeekStart = getWeekStart(now)
      const previousWeekStart = new Date(currentWeekStart)
      previousWeekStart.setDate(previousWeekStart.getDate() - 7)

      // Fetch timeseries data
      const rows = await db
        .select({
          occurredAt: deskStateTimeseries.occurredAt,
          positionMm: deskStateTimeseries.positionMm,
        })
        .from(deskStateTimeseries)
        .where(
          and(
            eq(deskStateTimeseries.deskId, deskId),
            gte(deskStateTimeseries.occurredAt, since),
            sql`${deskStateTimeseries.positionMm} IS NOT NULL`
          )
        )
        .orderBy(deskStateTimeseries.occurredAt)

      // Initialize accumulators
      const dailyMap = new Map<string, { standMs: number; sitMs: number }>()
      let totalStandMs = 0
      let totalSitMs = 0
      let currentWeekStandMs = 0
      let currentWeekSitMs = 0
      let currentWeekAdjustments = 0
      let previousWeekStandMs = 0
      let previousWeekSitMs = 0
      let previousWeekAdjustments = 0
      let prevPosition: number | null = null

      // Process timeseries
      for (let i = 0; i < rows.length - 1; i++) {
        const current = rows[i]
        const next = rows[i + 1]
        if (!current.occurredAt || !next.occurredAt) continue

        const currentTime = new Date(current.occurredAt)
        const nextTime = new Date(next.occurredAt)
        const dt = nextTime.getTime() - currentTime.getTime()

        // Skip invalid or huge gaps
        if (dt <= 0 || dt > 60 * 60 * 1000) continue

        const position = current.positionMm ?? threshold
        const isStanding = position >= threshold

        // Detect adjustments
        if (prevPosition !== null) {
          const wasStanding = prevPosition >= threshold
          if (wasStanding !== isStanding) {
            if (currentTime >= currentWeekStart) {
              currentWeekAdjustments++
            } else if (currentTime >= previousWeekStart) {
              previousWeekAdjustments++
            }
          }
        }
        prevPosition = position

        // Accumulate totals
        if (isStanding) {
          totalStandMs += dt
        } else {
          totalSitMs += dt
        }

        // Daily accumulation
        const dateKey = getLocalDateKey(currentTime)
        const dayBucket = dailyMap.get(dateKey) ?? { standMs: 0, sitMs: 0 }
        if (isStanding) {
          dayBucket.standMs += dt
        } else {
          dayBucket.sitMs += dt
        }
        dailyMap.set(dateKey, dayBucket)

        // Current week vs previous week
        if (currentTime >= currentWeekStart) {
          if (isStanding) currentWeekStandMs += dt
          else currentWeekSitMs += dt
        } else if (currentTime >= previousWeekStart) {
          if (isStanding) previousWeekStandMs += dt
          else previousWeekSitMs += dt
        }
      }

      // Build daily array for current week
      const daily = []
      for (let i = 0; i < 7; i++) {
        const d = new Date(currentWeekStart)
        d.setDate(d.getDate() + i)
        const dateKey = getLocalDateKey(d)
        const bucket = dailyMap.get(dateKey) ?? { standMs: 0, sitMs: 0 }
        daily.push({
          date: dateKey,
          dayOfWeek: getDayOfWeek(d),
          standMinutes: Math.round(bucket.standMs / 60000),
          sitMinutes: Math.round(bucket.sitMs / 60000),
        })
      }

      return c.json({
        deskId,
        deskName: deskRecord.name,
        since: since.toISOString(),
        currentWeek: {
          standMinutes: Math.round(currentWeekStandMs / 60000),
          sitMinutes: Math.round(currentWeekSitMs / 60000),
          adjustments: currentWeekAdjustments,
        },
        previousWeek: {
          standMinutes: Math.round(previousWeekStandMs / 60000),
          sitMinutes: Math.round(previousWeekSitMs / 60000),
          adjustments: previousWeekAdjustments,
        },
        daily,
        totalStandMinutes: Math.round(totalStandMs / 60000),
        totalSitMinutes: Math.round(totalSitMs / 60000),
      })
    }
  )

  // DESKS SUMMARY - Admin-only org-wide desk health metrics
  .get(
    '/desks-summary',
    requiredRole('admin'),
    zValidator('query', getDeskSummaryAnalyticsSchema),
    async (c) => {
      const user = c.get('user')
      const organization = await getActiveOrganization(user.id)
      if (!organization) {
        return c.json({ message: 'Organization not found' }, 404)
      }

      const { hours } = c.req.valid('query')
      const lookbackHours = Number(hours ?? 24)
      const since = new Date(Date.now() - Math.max(1, lookbackHours) * 60 * 60 * 1000)

      const desks = await db.select().from(desk).where(eq(desk.organizationId, organization.id))
      const deskIds = desks.map((d) => d.id)

      if (deskIds.length === 0) {
        return c.json({ summary: [], since })
      }

      // Collisions per desk
      const collisions = await db
        .select({
          deskId: deskStateTimeseries.deskId,
          collisions: count().as('collisions'),
        })
        .from(deskStateTimeseries)
        .where(
          and(
            eq(deskStateTimeseries.isCollision, true),
            gte(deskStateTimeseries.occurredAt, since),
            inArray(deskStateTimeseries.deskId, deskIds)
          )
        )
        .groupBy(deskStateTimeseries.deskId)

      // Commands per desk
      const commands = await db
        .select({
          deskId: deskCommand.deskId,
          total: count().as('total'),
          succeeded: sql<number>`SUM(CASE WHEN ${deskCommand.status} = 'succeeded' THEN 1 ELSE 0 END)`,
          failed: sql<number>`SUM(CASE WHEN ${deskCommand.status} = 'failed' THEN 1 ELSE 0 END)`,
        })
        .from(deskCommand)
        .where(and(gte(deskCommand.createdAt, since), inArray(deskCommand.deskId, deskIds)))
        .groupBy(deskCommand.deskId)

      // Uptime
      const uptime = await db
        .select({
          deskId: deskStateTimeseries.deskId,
          totalSamples: count().as('total_samples'),
          onlineSamples: sql<number>`SUM(CASE WHEN ${deskStateTimeseries.isOnline} = true THEN 1 ELSE 0 END)`,
        })
        .from(deskStateTimeseries)
        .where(
          and(
            gte(deskStateTimeseries.occurredAt, since),
            inArray(deskStateTimeseries.deskId, deskIds)
          )
        )
        .groupBy(deskStateTimeseries.deskId)

      const collisionMap = new Map(collisions.map((c) => [c.deskId, Number(c.collisions)]))
      const commandMap = new Map(commands.map((c) => [c.deskId, c]))
      const uptimeMap = new Map(uptime.map((u) => [u.deskId, u]))

      const summary = desks.map((d) => {
        const col = collisionMap.get(d.id) ?? 0
        const cmd = commandMap.get(d.id)
        const ut = uptimeMap.get(d.id)
        const uptimePct =
          ut && Number(ut.totalSamples) > 0
            ? Number(ut.onlineSamples) / Number(ut.totalSamples)
            : null
        return {
          deskId: d.id,
          collisions24h: col,
          commandsTotal: Number(cmd?.total ?? 0),
          commandsSucceeded: Number(cmd?.succeeded ?? 0),
          commandsFailed: Number(cmd?.failed ?? 0),
          uptimePct,
        }
      })

      return c.json({ summary, since })
    }
  )

  // SIT/STAND - Admin-only org-wide sit/stand analytics
  .get(
    '/sit-stand',
    requiredRole('admin'),
    zValidator('query', getSitStandAnalyticsSchema),
    async (c) => {
      const user = c.get('user')
      const organization = await getActiveOrganization(user.id)
      if (!organization) {
        return c.json({ message: 'Organization not found' }, 404)
      }

      const { hours } = c.req.valid('query')
      const lookbackHours = Number(hours ?? 168)
      const since = new Date(Date.now() - Math.max(1, lookbackHours) * 60 * 60 * 1000)

      const desksInOrg = await db
        .select({ id: desk.id })
        .from(desk)
        .where(eq(desk.organizationId, organization.id))

      const deskIds = desksInOrg.map((d) => d.id)
      if (!deskIds.length) {
        return c.json({
          since,
          hours: lookbackHours,
          totals: { sitMinutes: 0, standMinutes: 0 },
          daily: [],
        })
      }

      const metadataRows = await db
        .select({
          deskId: deskMetadata.deskId,
          minHeightMm: deskMetadata.minHeightMm,
          maxHeightMm: deskMetadata.maxHeightMm,
          sitStandThresholdMm: deskMetadata.sitStandThresholdMm,
        })
        .from(deskMetadata)
        .where(inArray(deskMetadata.deskId, deskIds))

      const thresholdMap = new Map<string, number>()
      for (const row of metadataRows) {
        const min = row.minHeightMm ?? MIN_HEIGHT_DEFAULT
        const max = row.maxHeightMm ?? MAX_HEIGHT_DEFAULT
        const midpoint = Math.round((min + max) / 2)
        thresholdMap.set(row.deskId, row.sitStandThresholdMm ?? midpoint)
      }

      const perDay = new Map<string, { sitMs: number; standMs: number }>()
      let totalSitMs = 0
      let totalStandMs = 0

      for (const deskId of deskIds) {
        const threshold =
          thresholdMap.get(deskId) ?? Math.round((MIN_HEIGHT_DEFAULT + MAX_HEIGHT_DEFAULT) / 2)

        const rows = await db
          .select({
            occurredAt: deskStateTimeseries.occurredAt,
            positionMm: deskStateTimeseries.positionMm,
          })
          .from(deskStateTimeseries)
          .where(
            and(
              eq(deskStateTimeseries.deskId, deskId),
              gte(deskStateTimeseries.occurredAt, since),
              sql`${deskStateTimeseries.positionMm} IS NOT NULL`
            )
          )
          .orderBy(deskStateTimeseries.occurredAt)

        if (rows.length < 2) continue

        for (let i = 0; i < rows.length - 1; i++) {
          const current = rows[i]
          const next = rows[i + 1]
          if (!current.occurredAt || !next.occurredAt) continue

          const dt = new Date(next.occurredAt).getTime() - new Date(current.occurredAt).getTime()
          if (dt <= 0 || dt > 60 * 60 * 1000) continue

          const position = current.positionMm ?? threshold
          const dateKey = new Date(current.occurredAt).toISOString().slice(0, 10)
          const bucket = perDay.get(dateKey) ?? { sitMs: 0, standMs: 0 }

          if (position >= threshold) {
            totalStandMs += dt
            bucket.standMs += dt
          } else {
            totalSitMs += dt
            bucket.sitMs += dt
          }

          perDay.set(dateKey, bucket)
        }
      }

      const daily = Array.from(perDay.entries())
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([date, value]) => ({
          date,
          sitMinutes: Math.round(value.sitMs / 60000),
          standMinutes: Math.round(value.standMs / 60000),
        }))

      return c.json({
        since,
        hours: lookbackHours,
        totals: {
          sitMinutes: Math.round(totalSitMs / 60000),
          standMinutes: Math.round(totalStandMs / 60000),
        },
        daily,
      })
    }
  )
