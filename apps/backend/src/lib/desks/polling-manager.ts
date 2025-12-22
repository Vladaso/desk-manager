import { db } from '@/db/db'
import { organization } from '@/db/schema'
import { eq, isNotNull } from 'drizzle-orm'
import { DeskService } from './desk-service'
import { WiFi2BleClient } from '../api/wifi2ble-client'
import { DeskPoller } from './poller'
import { CommandOrchestrator } from './command-orchestrator'
import { desk, deskPreset, deskPresetSchedule } from '@/db/schema'
import { getDayToken, isDailyScheduleDue, isOneTimeScheduleDue } from './scheduling'

type PollerEntry = {
  poller: DeskPoller
}

const pollers = new Map<string, PollerEntry>()
const reachableDeskIdsByOrg = new Map<string, Set<string>>()
const logger = console

const getApiKey = () => {
  const key = process.env.WIFI2BLE_BOX_API_KEY
  if (!key) {
    logger.warn('[DeskPolling] WIFI2BLE_BOX_API_KEY is not configured. Skipping polling.')
  }
  return key
}

const updateOrganizationStatus = async (
  organizationId: string,
  status: string,
  lastSyncedAt?: Date | null
) => {
  await db
    .update(organization)
    .set({
      wifiBleStatus: status,
      wifiBleLastSyncedAt: lastSyncedAt ?? null,
    })
    .where(eq(organization.id, organizationId))
}

const createService = (organizationId: string, wifiBleBoxUrl: string) => {
  const apiKey = getApiKey()
  if (!apiKey) {
    throw new Error('Cannot start poller without WIFI2BLE_BOX_API_KEY')
  }
  const client = new WiFi2BleClient(wifiBleBoxUrl, apiKey)
  return new DeskService(organizationId, client)
}

const resolveWifiBleUrl = (orgUrl?: string | null) => {
  if (orgUrl) return orgUrl
  return process.env.WIFI2BLE_BASE_URL || 'http://localhost:5000'
}

const startPoller = async (
  organizationId: string,
  wifiBleBoxUrl: string,
  intervalSeconds: number
) => {
  stopPoller(organizationId)

  const service = createService(organizationId, resolveWifiBleUrl(wifiBleBoxUrl))
  const orchestrator = new CommandOrchestrator(service)
  const scheduleRunner = createScheduleRunner(organizationId, service)
  const poller = new DeskPoller(service, {
    intervalMs: Math.max(1000, intervalSeconds * 1000),
    logger,
    onCycleComplete: async (result) => {
      if (result.success) {
        reachableDeskIdsByOrg.set(organizationId, new Set(result.desks.map((desk) => desk.deskId)))
        await Promise.all(
          result.desks.map((desk) => orchestrator.reconcileCommandState(desk.deskId))
        )
        await scheduleRunner.run()
        await updateOrganizationStatus(organizationId, 'connected', new Date())
      } else {
        await updateOrganizationStatus(organizationId, 'error', new Date())
      }
    },
  })

  poller.start()
  pollers.set(organizationId, { poller })
  await updateOrganizationStatus(organizationId, 'polling', null)
}

const stopPoller = (organizationId: string) => {
  const existing = pollers.get(organizationId)
  if (existing) {
    existing.poller.stop()
    pollers.delete(organizationId)
  }
}

export const isPollerActive = (organizationId: string) => pollers.has(organizationId)
export const setOrganizationStatus = updateOrganizationStatus
export const getReachableDeskIds = (organizationId: string) =>
  reachableDeskIdsByOrg.get(organizationId)
export const setReachableDeskIds = (organizationId: string, deskIds: string[]) => {
  reachableDeskIdsByOrg.set(organizationId, new Set(deskIds))
}

// --- Schedule executor (lightweight, in-memory once-per-day guard) ---
const scheduleRunHistory = new Map<string, string>() // scheduleId -> YYYY-MM-DD

const createScheduleRunner = (organizationId: string, service: DeskService) => {
  let lastCheck = 0

  const run = async () => {
    const now = Date.now()
    if (now - lastCheck < 30_000) {
      return
    }
    lastCheck = now

    const schedules = await db
      .select({
        id: deskPresetSchedule.id,
        deskId: deskPresetSchedule.deskId,
        presetId: deskPresetSchedule.presetId,
        timeOfDay: deskPresetSchedule.timeOfDay,
        executeAt: deskPresetSchedule.executeAt,
        daysOfWeek: deskPresetSchedule.daysOfWeek,
        heightMm: deskPreset.heightMm,
      })
      .from(deskPresetSchedule)
      .innerJoin(deskPreset, eq(deskPresetSchedule.presetId, deskPreset.id))
      .innerJoin(desk, eq(deskPresetSchedule.deskId, desk.id))
      .where(eq(desk.organizationId, organizationId))

    const nowDate = new Date()
    const todayToken = getDayToken(nowDate)

    for (const s of schedules) {
      // One-time schedule
      if (s.executeAt && isOneTimeScheduleDue(nowDate, s.executeAt)) {
        logger.info(
          `[ScheduleRunner] executing one-time schedule ${s.id} for desk ${s.deskId} at ${nowDate.toISOString()}`
        )
        await triggerSchedule(service, s, todayToken)
        await db.delete(deskPresetSchedule).where(eq(deskPresetSchedule.id, s.id))
        continue
      }

      // Daily/recurring by timeOfDay
      if (!s.timeOfDay) continue
      const alreadyRanToken = scheduleRunHistory.get(s.id)
      if (
        isDailyScheduleDue({
          now: nowDate,
          timeOfDay: s.timeOfDay,
          alreadyRanToken,
        })
      ) {
        logger.info(
          `[ScheduleRunner] executing daily schedule ${s.id} for desk ${s.deskId} at ${nowDate.toISOString()}`
        )
        await triggerSchedule(service, s, todayToken)
        scheduleRunHistory.set(s.id, todayToken)
      }
    }
  }

  return { run }
}

const triggerSchedule = async (
  service: DeskService,
  schedule: {
    id: string
    deskId: string
    heightMm: number | null
  },
  dayToken: string
) => {
  if (!schedule.heightMm) return
  try {
    await service.sendMoveCommand({
      deskId: schedule.deskId,
      positionMm: schedule.heightMm,
      source: 'schedule',
      idempotencyKey: `schedule:${schedule.id}:${dayToken}`,
      holdMs: 60_000,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    logger.warn(`[ScheduleRunner] failed for schedule ${schedule.id}: ${message}`)
  }
}

export const initializeDeskPolling = async () => {
  if (!getApiKey()) {
    return
  }

  const organizations = await db
    .select()
    .from(organization)
    .where(isNotNull(organization.wifiBleBoxUrl))

  await Promise.all(
    organizations
      .filter((org) => !!org.wifiBleBoxUrl)
      .map((org) =>
        startPoller(org.id, org.wifiBleBoxUrl as string, Number(org.pollIntervalSeconds ?? 5))
      )
  )
}

export const refreshOrganizationPoller = async (organizationId: string) => {
  const org = await db.query.organization.findFirst({
    where: eq(organization.id, organizationId),
  })
  if (!org) {
    return
  }

  if (!org.wifiBleBoxUrl) {
    stopPoller(organizationId)
    await updateOrganizationStatus(organizationId, 'not_configured', null)
    return
  }

  if (!getApiKey()) {
    return
  }

  await startPoller(organizationId, org.wifiBleBoxUrl, Number(org.pollIntervalSeconds ?? 5))
}
