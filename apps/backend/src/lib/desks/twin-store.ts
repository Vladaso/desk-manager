import { randomUUID } from 'node:crypto'
import { and, eq, gte, inArray, sql } from 'drizzle-orm'
import { db } from '@/db/db'
import {
  desk,
  deskCommand,
  deskEvent,
  deskAssignment,
  deskMetadata,
  deskShadow,
  deskStateTimeseries,
  user,
} from '@/db/schema'
import type { DeskDesiredState, DeskReportedState, DeskSnapshotResponse, DeskTwin } from './types'
import { mapSnapshotToReportedState } from './mappers'
import { MIN_HEIGHT_DEFAULT, MAX_HEIGHT_DEFAULT } from '@desk-manager/shared'

type UpsertDeskInput = {
  organizationId: string
  deskId: string
  snapshot: DeskSnapshotResponse
  desired?: DeskDesiredState
}

export class DeskTwinStore {
  static readonly RECENT_EVENT_WINDOW_MS = 10 * 60 * 1000
  static readonly TIMESERIES_MIN_INTERVAL_MS = 5_000
  static readonly TIMESERIES_FORCE_INTERVAL_MS = 30_000
  static readonly TIMESERIES_POSITION_DELTA_MM = 5
  static readonly TIMESERIES_SPEED_DELTA_MMS = 5

  constructor(private readonly database = db) {}

  async listDeskIdsByOrganization(organizationId: string) {
    const rows = await this.database
      .select({ deskId: desk.id })
      .from(desk)
      .where(eq(desk.organizationId, organizationId))
    return rows.map((row) => row.deskId)
  }

  async listActiveDeskIdsByOrganization(organizationId: string, maxAgeMs: number) {
    const cutoff = new Date(Date.now() - maxAgeMs)
    const rows = await this.database
      .select({ deskId: desk.id })
      .from(desk)
      .where(and(eq(desk.organizationId, organizationId), gte(desk.updatedAt, cutoff)))
    return rows.map((row) => row.deskId)
  }

  async pruneTimeseriesForOrganization(organizationId: string, maxAgeMs: number) {
    const cutoff = new Date(Date.now() - maxAgeMs)
    await this.database.execute(
      sql`DELETE FROM desk_state_timeseries USING desk WHERE desk_state_timeseries.desk_id = desk.id AND desk.organization_id = ${organizationId} AND desk_state_timeseries.occurred_at < ${cutoff}`
    )
  }

  async upsertDeskAndShadow(input: UpsertDeskInput): Promise<DeskTwin> {
    const { organizationId, deskId, snapshot, desired } = input
    const reported = mapSnapshotToReportedState(snapshot, { online: true })
    const now = new Date()

    await this.database
      .insert(desk)
      .values({
        id: deskId,
        organizationId,
        deviceId: deskId,
        name: snapshot.config?.name ?? deskId,
        manufacturer: snapshot.config?.manufacturer,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: desk.id,
        set: {
          name: snapshot.config?.name ?? deskId,
          manufacturer: snapshot.config?.manufacturer,
          updatedAt: now,
        },
      })

    const existingShadow = await this.database.query.deskShadow.findFirst({
      where: eq(deskShadow.deskId, deskId),
      columns: {
        desired: true,
        reported: true,
      },
    })
    const desiredPayload =
      desired ?? (existingShadow?.desired as DeskDesiredState | undefined) ?? {}
    const previousReported = existingShadow?.reported as DeskReportedState | undefined

    await this.ensureMetadata(deskId)

    const updatedShadow = await this.database
      .insert(deskShadow)
      .values({
        deskId,
        reported,
        desired: desiredPayload,
        version: 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: deskShadow.deskId,
        set: {
          reported,
          ...(desired ? { desired } : {}),
          version: sql`${deskShadow.version} + 1`,
          updatedAt: now,
        },
      })
      .returning()

    await this.detectEvents(deskId, previousReported, reported)
    await this.appendTimeseries(deskId, reported, previousReported)

    const shadowRow = updatedShadow[0]
    return {
      deskId,
      reported,
      desired: shadowRow?.desired as DeskDesiredState | undefined,
      version: shadowRow?.version ?? 1,
      updatedAt: shadowRow?.updatedAt ?? now,
    }
  }

  async appendTimeseries(
    deskId: string,
    reported: DeskReportedState,
    previous?: DeskReportedState
  ) {
    if (!this.shouldAppendTimeseries(reported, previous)) {
      return
    }
    await this.database.insert(deskStateTimeseries).values({
      id: randomUUID(),
      deskId,
      occurredAt: reported.capturedAt,
      positionMm: reported.positionMm,
      speedMms: reported.speedMms,
      status: reported.status,
      isMoving: Math.abs(reported.speedMms) > 0,
      isOnline: reported.online,
      isCollision: reported.status === 'Collision' || !!reported.flags.isAntiCollision,
      payload: reported.raw ?? {},
    })
  }

  private shouldAppendTimeseries(current: DeskReportedState, previous?: DeskReportedState) {
    if (!previous) {
      return true
    }

    const now = current.capturedAt?.getTime() ?? Date.now()
    const prevTime = new Date(previous.capturedAt).getTime() ?? now
    const elapsed = Math.max(0, now - prevTime)
    if (elapsed >= DeskTwinStore.TIMESERIES_FORCE_INTERVAL_MS) {
      return true
    }
    if (elapsed < DeskTwinStore.TIMESERIES_MIN_INTERVAL_MS) {
      return false
    }

    const positionDelta = Math.abs(current.positionMm - previous.positionMm)
    const speedDelta = Math.abs((current.speedMms ?? 0) - (previous.speedMms ?? 0))
    const collisionNow = current.status === 'Collision' || Boolean(current.flags?.isAntiCollision)
    const collisionPrev =
      previous.status === 'Collision' || Boolean(previous.flags?.isAntiCollision)

    return (
      current.status !== previous.status ||
      current.online !== previous.online ||
      collisionNow !== collisionPrev ||
      positionDelta >= DeskTwinStore.TIMESERIES_POSITION_DELTA_MM ||
      speedDelta >= DeskTwinStore.TIMESERIES_SPEED_DELTA_MMS
    )
  }

  async appendEvent(params: {
    deskId: string
    type: string
    payload?: Record<string, unknown>
    correlationId?: string
  }) {
    const { deskId, type, payload = {}, correlationId } = params
    await this.database.insert(deskEvent).values({
      id: randomUUID(),
      deskId,
      type,
      payload,
      correlationId,
    })
  }

  private async ensureMetadata(deskId: string) {
    await this.database
      .insert(deskMetadata)
      .values({
        deskId,
        minHeightMm: MIN_HEIGHT_DEFAULT,
        maxHeightMm: MAX_HEIGHT_DEFAULT,
        nominalSpeedMms: 32,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: deskMetadata.deskId,
        set: {
          updatedAt: new Date(),
        },
      })
  }

  private async detectEvents(
    deskId: string,
    previous?: DeskReportedState,
    current?: DeskReportedState
  ) {
    if (!previous || !current) {
      return
    }

    const events: Array<{ type: string; payload?: Record<string, unknown> }> = []

    if (previous.status !== 'Collision' && current.status === 'Collision') {
      events.push({
        type: 'collision',
        payload: {
          previousStatus: previous.status,
          capturedAt: current.capturedAt,
          positionMm: current.positionMm,
        },
      })
    }

    if (previous.online && !current.online) {
      events.push({
        type: 'power_off',
        payload: {
          capturedAt: current.capturedAt,
          positionMm: current.positionMm,
        },
      })
    }

    if (!previous.online && current.online) {
      events.push({
        type: 'power_on',
        payload: {
          capturedAt: current.capturedAt,
          positionMm: current.positionMm,
        },
      })
    }

    if (events.length === 0) {
      return
    }

    await Promise.all(
      events.map((event) =>
        this.appendEvent({
          deskId,
          type: event.type,
          payload: event.payload,
        })
      )
    )
  }

  async updateCommandStatus(
    commandId: string,
    status: 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled',
    options: { errorCode?: string; errorMessage?: string } = {}
  ) {
    await this.database
      .update(deskCommand)
      .set({
        status,
        errorCode: options.errorCode,
        errorMessage: options.errorMessage,
        updatedAt: new Date(),
      })
      .where(eq(deskCommand.id, commandId))
  }

  async createCommand(params: {
    deskId: string
    source: DeskDesiredState['source']
    payload: Record<string, unknown>
    priority?: number
    requestedByUserId?: string
    idempotencyKey?: string
  }) {
    const commandId = randomUUID()
    await this.database.insert(deskCommand).values({
      id: commandId,
      deskId: params.deskId,
      source: params.source,
      requestedByUserId: params.requestedByUserId,
      payload: params.payload,
      priority: params.priority ?? 100,
      status: 'queued',
      idempotencyKey: params.idempotencyKey,
    })
    return commandId
  }

  async getShadow(deskId: string): Promise<DeskTwin | null> {
    const row = await this.database.query.deskShadow.findFirst({
      where: eq(deskShadow.deskId, deskId),
    })
    if (!row) {
      return null
    }
    return {
      deskId,
      reported: row.reported as DeskReportedState,
      desired: row.desired as DeskDesiredState,
      version: row.version,
      updatedAt: row.updatedAt,
    }
  }

  async listTwinsByOrganization(organizationId: string): Promise<DeskTwin[]> {
    const rows = await this.database
      .select({
        deskId: desk.id,
        reported: deskShadow.reported,
        desired: deskShadow.desired,
        version: deskShadow.version,
        updatedAt: deskShadow.updatedAt,
      })
      .from(desk)
      .leftJoin(deskShadow, eq(desk.id, deskShadow.deskId))
      .where(eq(desk.organizationId, organizationId))

    return rows
      .filter((row) => row.reported)
      .map((row) => ({
        deskId: row.deskId,
        reported: row.reported as DeskReportedState,
        desired: row.desired as DeskDesiredState,
        version: row.version ?? 0,
        updatedAt: row.updatedAt ?? new Date(0),
      }))
  }

  async markDeskOffline(params: { organizationId: string; deskId: string }): Promise<DeskTwin> {
    const { organizationId, deskId } = params
    const now = new Date()
    const existingShadow = await this.database.query.deskShadow.findFirst({
      where: eq(deskShadow.deskId, deskId),
    })

    const existingReported = existingShadow?.reported as DeskReportedState | undefined
    const existingDesired = existingShadow?.desired as DeskDesiredState | undefined
    const reported: DeskReportedState = existingReported
      ? {
          ...existingReported,
          online: false,
          status: existingReported.status ?? 'PowerOff',
          capturedAt: now,
        }
      : {
          positionMm: 0,
          speedMms: 0,
          status: 'PowerOff',
          flags: {},
          usage: {},
          lastErrors: [],
          online: false,
          capturedAt: now,
        }

    await this.database
      .insert(desk)
      .values({
        id: deskId,
        organizationId,
        deviceId: deskId,
        name: deskId,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: desk.id,
        set: {
          updatedAt: now,
        },
      })

    const shadowRow = await this.database
      .insert(deskShadow)
      .values({
        deskId,
        reported,
        desired: existingDesired ?? {},
        version: 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: deskShadow.deskId,
        set: {
          reported,
          desired: existingDesired ?? deskShadow.desired,
          version: sql`${deskShadow.version} + 1`,
          updatedAt: now,
        },
      })
      .returning()

    return {
      deskId,
      reported,
      desired: shadowRow[0]?.desired as DeskDesiredState | undefined,
      version: shadowRow[0]?.version ?? 1,
      updatedAt: shadowRow[0]?.updatedAt ?? now,
    }
  }

  async setDesiredState(deskId: string, desired: DeskDesiredState) {
    const now = new Date()
    const existingShadow = await this.database.query.deskShadow.findFirst({
      where: eq(deskShadow.deskId, deskId),
    })

    if (!existingShadow) {
      const placeholderReported: DeskReportedState = {
        positionMm: 0,
        speedMms: 0,
        status: 'Unknown',
        flags: {},
        usage: {},
        lastErrors: [],
        online: false,
        capturedAt: now,
      }

      await this.database.insert(deskShadow).values({
        deskId,
        reported: placeholderReported,
        desired,
        version: 1,
        updatedAt: now,
      })
      return
    }

    await this.database
      .update(deskShadow)
      .set({
        desired,
        version: existingShadow.version + 1,
        updatedAt: now,
      })
      .where(eq(deskShadow.deskId, deskId))
  }

  async updateDesired(deskId: string, updates: Partial<DeskDesiredState>) {
    const now = new Date()
    const existingShadow = await this.database.query.deskShadow.findFirst({
      where: eq(deskShadow.deskId, deskId),
    })

    if (!existingShadow) {
      await this.setDesiredState(deskId, updates as DeskDesiredState)
      return
    }

    const merged: DeskDesiredState = {
      ...(existingShadow.desired as DeskDesiredState),
      ...updates,
    }

    await this.database
      .update(deskShadow)
      .set({
        desired: merged,
        version: existingShadow.version + 1,
        updatedAt: now,
      })
      .where(eq(deskShadow.deskId, deskId))
  }

  async getMetadata(deskId: string) {
    return this.database.query.deskMetadata.findFirst({
      where: eq(deskMetadata.deskId, sql`${deskId}`),
    })
  }

  async listMetadataByDeskIds(deskIds: string[]) {
    if (!deskIds.length) {
      return []
    }

    const rows = await Promise.all(
      deskIds.map(async (deskId) => {
        const result = await this.database
          .select({
            deskId: deskMetadata.deskId,
            minHeightMm: deskMetadata.minHeightMm,
            maxHeightMm: deskMetadata.maxHeightMm,
            nominalSpeedMms: deskMetadata.nominalSpeedMms,
            capabilities: deskMetadata.capabilities,
            sensors: deskMetadata.sensors,
          })
          .from(deskMetadata)
          .where(sql`${deskMetadata.deskId} = ${deskId}`)
          .limit(1)
        return result[0] ?? null
      })
    )

    return rows.filter((row): row is (typeof rows)[number] => Boolean(row))
  }

  async listLatestCommands(deskIds: string[]) {
    if (!deskIds.length) {
      return []
    }

    const commands = await Promise.all(
      deskIds.map(async (deskId) => {
        const rows = await this.database
          .select({
            id: deskCommand.id,
            deskId: deskCommand.deskId,
            status: deskCommand.status,
            payload: deskCommand.payload,
            errorCode: deskCommand.errorCode,
            errorMessage: deskCommand.errorMessage,
            updatedAt: deskCommand.updatedAt,
            createdAt: deskCommand.createdAt,
          })
          .from(deskCommand)
          .where(sql`${deskCommand.deskId} = ${deskId}`)
          .orderBy(sql`${deskCommand.createdAt} DESC`)
          .limit(1)
        return rows[0] ?? null
      })
    )

    return commands.filter((row): row is (typeof commands)[number] => Boolean(row))
  }

  async listAssignmentsByDeskIds(deskIds: string[]) {
    if (!deskIds.length) {
      return []
    }

    return this.database
      .select({
        deskId: deskAssignment.deskId,
        userId: deskAssignment.userId,
        role: deskAssignment.role,
        status: deskAssignment.status,
        userName: user.name,
        userEmail: user.email,
      })
      .from(deskAssignment)
      .innerJoin(user, eq(deskAssignment.userId, user.id))
      .where(and(inArray(deskAssignment.deskId, deskIds), eq(deskAssignment.status, 'active')))
  }

  async listLatestEvents(deskIds: string[]) {
    if (!deskIds.length) {
      return []
    }

    const since = new Date(Date.now() - DeskTwinStore.RECENT_EVENT_WINDOW_MS)

    const events = await Promise.all(
      deskIds.map(async (deskId) => {
        const rows = await this.database
          .select({
            id: deskEvent.id,
            deskId: deskEvent.deskId,
            type: deskEvent.type,
            payload: deskEvent.payload,
            occurredAt: deskEvent.occurredAt,
          })
          .from(deskEvent)
          .where(sql`${deskEvent.deskId} = ${deskId} AND ${deskEvent.occurredAt} >= ${since}`)
          .orderBy(sql`${deskEvent.occurredAt} DESC`)
          .limit(1)
        return rows[0] ?? null
      })
    )

    return events.filter((row): row is (typeof events)[number] => Boolean(row))
  }

  async listEventsForDesk(deskId: string, limit = 10) {
    return this.database
      .select({
        id: deskEvent.id,
        deskId: deskEvent.deskId,
        type: deskEvent.type,
        payload: deskEvent.payload,
        occurredAt: deskEvent.occurredAt,
      })
      .from(deskEvent)
      .where(sql`${deskEvent.deskId} = ${deskId}`)
      .orderBy(sql`${deskEvent.occurredAt} DESC`)
      .limit(limit)
  }
}
