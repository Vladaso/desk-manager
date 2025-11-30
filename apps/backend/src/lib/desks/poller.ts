import { Wifi2BleClient } from '@/api/wifi2ble-box-client'
import { db } from '@/db/db'
import { organization as organizationTable, desk as deskTable } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { Logger } from '../logger/logger'

type PollerOptions = {
  intervalMs?: number
}

export class DeskPoller {
  private timer?: ReturnType<typeof setTimeout>
  private running = false
  private readonly logger = new Logger(DeskPoller.name)

  constructor(private readonly options: PollerOptions = { intervalMs: 5000 }) {}

  start() {
    if (this.running) {
      return
    }
    this.running = true
    this.scheduleNext(this.options.intervalMs ?? 5000)
  }

  stop() {
    this.running = false
    if (this.timer) {
      clearTimeout(this.timer)
    }
  }

  private scheduleNext(delay: number) {
    if (!this.running) {
      return
    }
    this.timer = setTimeout(() => this.tick(), delay)
  }

  private async syncAllDesks() {
    const apiKey = process.env.WIFI2BLE_BOX_API_KEY

    if (!apiKey) {
      throw new Error('WIFI2BLE_BOX_API_KEY is not configured')
    }

    const organizations = await db.query.organization.findMany()

    for (const organization of organizations) {
      if (!organization.wifiBleBoxUrl) {
        continue
      }

      const client = new Wifi2BleClient({ apiKey, baseURL: organization.wifiBleBoxUrl })
      const deskIds = await client.getAllDesks()

      await db.transaction(async (tx) => {
        for (const deskId of deskIds) {
          const desk = await client.getDesk(deskId)

          await tx
            .insert(deskTable)
            .values({
              id: deskId,
              organizationId: organization.id,
              name: desk.config?.name ?? 'Unknown',
              manufacturer: desk.config?.manufacturer ?? 'Unknown',
              positionMm: desk.state?.position_mm,
              speedMms: desk.state?.speed_mms,
              status: desk.state?.status,
            })
            .onConflictDoUpdate({
              target: [deskTable.id, deskTable.organizationId],
              set: {
                positionMm: desk.state?.position_mm,
                speedMms: desk.state?.speed_mms,
                status: desk.state?.status,
              },
            })
        }

        await tx
          .update(organizationTable)
          .set({ wifiBleLastSyncedAt: new Date() })
          .where(eq(organizationTable.id, organization.id))

        this.logger.info(`Synced desks for organization ${organization.id}`)
      })
    }
  }

  private async tick() {
    if (!this.running) {
      return
    }

    try {
      await this.syncAllDesks()
    } catch (error) {
      console.error('Error syncing desks:', error)
    } finally {
      this.scheduleNext(this.options.intervalMs ?? 5000)
    }
  }
}
