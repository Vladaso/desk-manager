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
