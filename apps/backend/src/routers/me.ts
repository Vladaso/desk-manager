import { Hono } from 'hono'
import type { ExtendedContext } from '@/types'
import { db } from '@/db/db'
import { desk, deskAssignment, deskMetadata, deskStateTimeseries } from '@/db/schema'
import { and, eq, gte, inArray, sql } from 'drizzle-orm'
import { getActiveOrganization } from '@/lib/auth/organization'
import { MIN_HEIGHT_DEFAULT, MAX_HEIGHT_DEFAULT } from '@desk-manager/shared'

type DailySitStand = {
  date: string
  sitMinutes: number
  standMinutes: number
}

type DeskSitStand = {
  deskId: string
  sitMinutes: number
  standMinutes: number
}

type WeekSummary = {
  standMinutes: number
  sitMinutes: number
  adjustments: number
}

type DailyAnalytics = {
  date: string
  dayOfWeek: string
  standMinutes: number
  sitMinutes: number
}

type WeeklyAnalytics = {
  weekStart: string
  weekLabel: string
  standMinutes: number
}

type TimeOfDayAnalytics = {
  morning: number
  afternoon: number
  evening: number
  night: number
}

type AnalyticsResponse = {
  hasEnoughData: boolean //to determine what to show
  dataStartDate: string | null // when we first started tracking

  // Current vs Previous week
  currentWeek: WeekSummary
  previousWeek: WeekSummary

  daily: DailyAnalytics[]

  weekly: WeeklyAnalytics[]

  totalStandMinutes: number
  totalSitMinutes: number

  // Time of day breakdown for pie chart
  timeOfDay: TimeOfDayAnalytics
}

/**
 * Get day of week abbreviation from a date
 * @example getDayOfWeek(new Date('2025-12-18')) → "Thu"
 */
function getDayOfWeek(date: Date): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return days[date.getDay()]
}

/**
 * Get a consistent date key in YYYY-MM-DD format
 * Uses LOCAL date (not UTC) to avoid timezone issues
 */
function getLocalDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getWeekLabel(date: Date): string {
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ]
  return `${months[date.getMonth()]} ${date.getDate()}`
}

function getWeekStart(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1) // Adjust when day is Sunday
  d.setDate(diff)
  d.setHours(0, 0, 0, 0)
  return d
}

/**
 * @param hour 0-23
 * @returns 'morning' | 'afternoon' | 'evening' | 'night'
 */
function getTimeOfDayPeriod(hour: number): keyof TimeOfDayAnalytics {
  if (hour >= 6 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 18) return 'afternoon'
  if (hour >= 18 && hour < 24) return 'evening'
  return 'night' // 0-6
}

export const meRouter = new Hono<ExtendedContext>()
  /**
   * List desks assigned to the current user in the active organization.
   * This is a lightweight helper for mobile / "my desk" views.
   */
  .get('/desks', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const assignments = await db
      .select({
        deskId: deskAssignment.deskId,
      })
      .from(deskAssignment)
      .innerJoin(desk, eq(deskAssignment.deskId, desk.id))
      .where(
        and(
          eq(deskAssignment.userId, user.id),
          eq(deskAssignment.status, 'active'),
          eq(desk.organizationId, organization.id)
        )
      )

    const deskIds = assignments.map((a) => a.deskId)
    if (!deskIds.length) {
      return c.json({ desks: [] })
    }

    const desksRows = await db
      .select({
        id: desk.id,
        name: desk.name,
        deviceId: desk.deviceId,
      })
      .from(desk)
      .where(inArray(desk.id, deskIds))

    return c.json({
      desks: desksRows,
    })
  })
  /**
   * Aggregate sit/stand time for the current user over the last N days.
   * Uses desk_state_timeseries and a per-desk threshold (metadata or default)
   * to approximate durations.
   */
  .get('/desk-stats', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    const daysParam = Number(c.req.query('days') ?? 7)
    const days = Number.isFinite(daysParam) ? Math.min(Math.max(daysParam, 1), 30) : 7
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

    const assignments = await db
      .select({
        deskId: deskAssignment.deskId,
      })
      .from(deskAssignment)
      .innerJoin(desk, eq(deskAssignment.deskId, desk.id))
      .where(
        and(
          eq(deskAssignment.userId, user.id),
          eq(deskAssignment.status, 'active'),
          eq(desk.organizationId, organization.id)
        )
      )

    const deskIds = assignments.map((a) => a.deskId)
    if (!deskIds.length) {
      return c.json({
        since,
        days,
        desks: [] as DeskSitStand[],
        daily: [] as DailySitStand[],
      })
    }

    // Load thresholds per desk; fall back to mid-range between min/max or a sensible default.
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

    const perDesk: DeskSitStand[] = []
    const perDay = new Map<string, { sitMs: number; standMs: number }>()

    // Process each desk separately to keep the logic easy to understand.
    for (const deskId of deskIds) {
      const threshold =
        thresholdMap.get(deskId) ?? Math.round((MIN_HEIGHT_DEFAULT + MAX_HEIGHT_DEFAULT) / 2)

      const rows = await db
        .select({
          occurredAt: deskStateTimeseries.occurredAt,
          positionMm: deskStateTimeseries.positionMm,
          isOnline: deskStateTimeseries.isOnline,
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

      if (rows.length < 2) {
        perDesk.push({ deskId, sitMinutes: 0, standMinutes: 0 })
        continue
      }

      let sitMs = 0
      let standMs = 0

      for (let i = 0; i < rows.length - 1; i++) {
        const current = rows[i]
        const next = rows[i + 1]
        if (!current.occurredAt || !next.occurredAt) continue

        const dt = new Date(next.occurredAt).getTime() - new Date(current.occurredAt).getTime()
        if (dt <= 0) continue

        // Ignore extremely large gaps (desk offline / poller stopped).
        if (dt > 60 * 60 * 1000) continue

        const position = current.positionMm ?? threshold
        const dateKey = new Date(current.occurredAt).toISOString().slice(0, 10)
        const bucket = perDay.get(dateKey) ?? { sitMs: 0, standMs: 0 }

        if (position >= threshold) {
          standMs += dt
          bucket.standMs += dt
        } else {
          sitMs += dt
          bucket.sitMs += dt
        }

        perDay.set(dateKey, bucket)
      }

      perDesk.push({
        deskId,
        sitMinutes: Math.round(sitMs / 60000),
        standMinutes: Math.round(standMs / 60000),
      })
    }

    const daily: DailySitStand[] = Array.from(perDay.entries())
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([date, value]) => ({
        date,
        sitMinutes: Math.round(value.sitMs / 60000),
        standMinutes: Math.round(value.standMs / 60000),
      }))

    return c.json({
      since,
      days,
      desks: perDesk,
      daily,
    })
  })

  // ============================================================================
  // ANALYTICS ENDPOINT - Provides all data needed for mobile analytics charts
  // ============================================================================
  /**
   * GET /api/me/analytics
   *
   * Returns comprehensive analytics data for the mobile app charts:
   * - Current week vs previous week comparison (for stat cards)
   * - Daily breakdown for last 7 days (for bar chart)
   * - Weekly totals for last 8 weeks (for line chart)
   * - Sit/stand distribution (for pie chart)
   * - Time of day breakdown (for pie chart)
   *
   * Query params:
   * - timezone: IANA timezone string (e.g., "Europe/Prague") - defaults to UTC
   */
  .get('/analytics', async (c) => {
    const user = c.get('user')
    const organization = await getActiveOrganization(user.id)
    if (!organization) {
      return c.json({ message: 'Organization not found' }, 404)
    }

    // Get user's timezone from query param (mobile app should send this)
    const timezone = c.req.query('timezone') ?? 'UTC'

    // DEV MODE: Add ?dev=true to lower the data threshold for testing
    const devMode = c.req.query('dev') === 'true'

    // Optional desk filtering: if provided, only show analytics for this desk
    const selectedDeskId = c.req.query('desk_id')

    // We need 8 weeks of data for the line chart + current week
    const weeksNeeded = 9
    const since = new Date(Date.now() - weeksNeeded * 7 * 24 * 60 * 60 * 1000)

    // Find user's assigned desks
    const assignments = await db
      .select({ deskId: deskAssignment.deskId })
      .from(deskAssignment)
      .innerJoin(desk, eq(deskAssignment.deskId, desk.id))
      .where(
        and(
          eq(deskAssignment.userId, user.id),
          eq(deskAssignment.status, 'active'),
          eq(desk.organizationId, organization.id),
          // If desk_id is provided, only include that desk
          selectedDeskId ? eq(deskAssignment.deskId, selectedDeskId) : undefined
        )
      )

    const deskIds = assignments.map((a) => a.deskId)

    if (selectedDeskId && (!deskIds.length || !deskIds.includes(selectedDeskId))) {
      return c.json({ message: 'Desk not found or not assigned to user' }, 404)
    }

    // Return empty response if user has no desks
    if (!deskIds.length) {
      return c.json<AnalyticsResponse>({
        hasEnoughData: false,
        dataStartDate: null,
        currentWeek: { standMinutes: 0, sitMinutes: 0, adjustments: 0 },
        previousWeek: { standMinutes: 0, sitMinutes: 0, adjustments: 0 },
        daily: [],
        weekly: [],
        totalStandMinutes: 0,
        totalSitMinutes: 0,
        timeOfDay: { morning: 0, afternoon: 0, evening: 0, night: 0 },
      })
    }

    // Load sit/stand threshold for each desk
    const metadataRows = await db
      .select({
        deskId: deskMetadata.deskId,
        minHeightMm: deskMetadata.minHeightMm,
        maxHeightMm: deskMetadata.maxHeightMm,
        sitStandThresholdMm: deskMetadata.sitStandThresholdMm,
      })
      .from(deskMetadata)
      .where(inArray(deskMetadata.deskId, deskIds))

    // Build threshold map (desk ID → threshold in mm)
    const thresholdMap = new Map<string, number>()
    for (const row of metadataRows) {
      const min = row.minHeightMm ?? MIN_HEIGHT_DEFAULT
      const max = row.maxHeightMm ?? MAX_HEIGHT_DEFAULT
      const midpoint = Math.round((min + max) / 2)
      thresholdMap.set(row.deskId, row.sitStandThresholdMm ?? midpoint)
    }

    // Initialize accumulators for all our metrics
    const dailyMap = new Map<string, { standMs: number; sitMs: number }>()
    const weeklyMap = new Map<string, { standMs: number }>()
    const timeOfDayAccum: TimeOfDayAnalytics = { morning: 0, afternoon: 0, evening: 0, night: 0 }

    let totalStandMs = 0
    let totalSitMs = 0
    let currentWeekStandMs = 0
    let currentWeekSitMs = 0
    let currentWeekAdjustments = 0
    let previousWeekStandMs = 0
    let previousWeekSitMs = 0
    let previousWeekAdjustments = 0

    // Calculate week boundaries
    const now = new Date()
    const currentWeekStart = getWeekStart(now)
    const previousWeekStart = new Date(currentWeekStart)
    previousWeekStart.setDate(previousWeekStart.getDate() - 7)

    let dataStartDate: Date | null = null

    // Process timeseries data for each desk
    for (const deskId of deskIds) {
      const threshold =
        thresholdMap.get(deskId) ?? Math.round((MIN_HEIGHT_DEFAULT + MAX_HEIGHT_DEFAULT) / 2)

      // Fetch all timeseries rows for this desk since our lookback window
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

      // Track the earliest data point
      if (rows[0].occurredAt && (!dataStartDate || rows[0].occurredAt < dataStartDate)) {
        dataStartDate = rows[0].occurredAt
      }

      // Track previous position to detect adjustments (threshold crossings)
      let prevPosition: number | null = null

      // Process consecutive rows to calculate durations
      for (let i = 0; i < rows.length - 1; i++) {
        const current = rows[i]
        const next = rows[i + 1]
        if (!current.occurredAt || !next.occurredAt) continue

        const currentTime = new Date(current.occurredAt)
        const nextTime = new Date(next.occurredAt)
        const dt = nextTime.getTime() - currentTime.getTime()

        // Skip invalid or huge gaps (desk offline)
        if (dt <= 0 || dt > 60 * 60 * 1000) continue

        const position = current.positionMm ?? threshold
        const isStanding = position >= threshold

        // Detect adjustment: position crossed the threshold
        if (prevPosition !== null) {
          const wasStanding = prevPosition >= threshold
          if (wasStanding !== isStanding) {
            // Threshold crossing detected!
            if (currentTime >= currentWeekStart) {
              currentWeekAdjustments++
            } else if (currentTime >= previousWeekStart) {
              previousWeekAdjustments++
            }
          }
        }
        prevPosition = position

        // Accumulate time in the right buckets
        const durationMs = dt

        // Total accumulation
        if (isStanding) {
          totalStandMs += durationMs
        } else {
          totalSitMs += durationMs
        }

        // Daily accumulation (for bar chart)
        const dateKey = getLocalDateKey(currentTime)
        const dayBucket = dailyMap.get(dateKey) ?? { standMs: 0, sitMs: 0 }
        if (isStanding) {
          dayBucket.standMs += durationMs
        } else {
          dayBucket.sitMs += durationMs
        }
        dailyMap.set(dateKey, dayBucket)

        // Weekly accumulation (for line chart)
        const weekStart = getWeekStart(currentTime)
        const weekKey = getLocalDateKey(weekStart)
        const weekBucket = weeklyMap.get(weekKey) ?? { standMs: 0 }
        if (isStanding) {
          weekBucket.standMs += durationMs
        }
        weeklyMap.set(weekKey, weekBucket)

        // Current week vs previous week
        if (currentTime >= currentWeekStart) {
          if (isStanding) currentWeekStandMs += durationMs
          else currentWeekSitMs += durationMs
        } else if (currentTime >= previousWeekStart) {
          if (isStanding) previousWeekStandMs += durationMs
          else previousWeekSitMs += durationMs
        }

        // Time of day accumulation (for pie chart)
        if (isStanding) {
          const hour = currentTime.getHours()
          const period = getTimeOfDayPeriod(hour)
          timeOfDayAccum[period] += durationMs
        }
      }
    }

    // Build daily array (current week: Monday-Sunday)
    const daily: DailyAnalytics[] = []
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

    // Build weekly array (last 8 weeks)
    const weekly: WeeklyAnalytics[] = []
    const eightWeeksAgo = new Date(currentWeekStart)
    eightWeeksAgo.setDate(eightWeeksAgo.getDate() - 7 * 7) // Go back 7 more weeks

    for (let i = 0; i < 8; i++) {
      const weekStart = new Date(eightWeeksAgo)
      weekStart.setDate(weekStart.getDate() + i * 7)
      const weekKey = getLocalDateKey(weekStart)
      const bucket = weeklyMap.get(weekKey) ?? { standMs: 0 }
      weekly.push({
        weekStart: weekKey,
        weekLabel: getWeekLabel(weekStart),
        standMinutes: Math.round(bucket.standMs / 60000),
      })
    }

    // Determine if we have enough data
    // Production: at least 1 hour of total tracked time
    // Dev mode: at least 1 minute (for testing)
    const minDataThreshold = devMode ? 60 * 1000 : 60 * 60 * 1000
    const hasEnoughData = totalStandMs + totalSitMs >= minDataThreshold

    return c.json<AnalyticsResponse>({
      hasEnoughData,
      dataStartDate: dataStartDate?.toISOString() ?? null,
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
      weekly,
      totalStandMinutes: Math.round(totalStandMs / 60000),
      totalSitMinutes: Math.round(totalSitMs / 60000),
      timeOfDay: {
        morning: Math.round(timeOfDayAccum.morning / 60000),
        afternoon: Math.round(timeOfDayAccum.afternoon / 60000),
        evening: Math.round(timeOfDayAccum.evening / 60000),
        night: Math.round(timeOfDayAccum.night / 60000),
      },
    })
  })
