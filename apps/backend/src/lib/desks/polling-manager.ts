import { db } from '@/db/db'
import { organization } from '@/db/schema'
import { eq, isNotNull } from 'drizzle-orm'
import { DeskService } from './desk-service'
import { WiFi2BleClient } from './wifi2ble-client'
import { DeskPoller } from './poller'
import { CommandOrchestrator } from './command-orchestrator'

type PollerEntry = {
  poller: DeskPoller
}

const pollers = new Map<string, PollerEntry>()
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
  const poller = new DeskPoller(service, {
    intervalMs: Math.max(1000, intervalSeconds * 1000),
    logger,
    onCycleComplete: async (result) => {
      if (result.success) {
        await Promise.all(
          result.desks.map((desk) => orchestrator.reconcileCommandState(desk.deskId))
        )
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
