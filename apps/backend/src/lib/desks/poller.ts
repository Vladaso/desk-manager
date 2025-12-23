import type { DeskTwin } from './types'
import type { DeskService } from './desk-service'

type PollerCycleResult = { success: true; desks: DeskTwin[] } | { success: false; error: unknown }

type PollerOptions = {
  intervalMs?: number
  onSnapshot?: (desk: DeskTwin) => void | Promise<void>
  onCycleComplete?: (result: PollerCycleResult) => void | Promise<void>
  logger?: Pick<Console, 'info' | 'warn' | 'error'>
}

export class DeskPoller {
  private timer?: ReturnType<typeof setTimeout>
  private running = false
  private lastSuccessLogAt = 0

  constructor(
    private readonly service: DeskService,
    private readonly options: PollerOptions = {}
  ) {}

  start() {
    if (this.running) {
      return
    }
    this.running = true
    this.scheduleNext(0)
    this.options.logger?.info?.('[DeskPoller] started')
  }

  stop() {
    this.running = false
    if (this.timer) {
      clearTimeout(this.timer)
    }
    this.options.logger?.info?.('[DeskPoller] stopped')
  }

  private scheduleNext(delay: number) {
    if (!this.running) {
      return
    }
    this.timer = setTimeout(() => this.tick(), delay)
  }

  private async tick() {
    if (!this.running) {
      return
    }

    try {
      const startedAt = Date.now()
      const desks = await this.service.syncAllDesks()
      const durationMs = Date.now() - startedAt
      if (Date.now() - this.lastSuccessLogAt > 30_000) {
        this.lastSuccessLogAt = Date.now()
        this.options.logger?.info?.(
          `[DeskPoller] tick ok: desks=${desks.length} duration=${durationMs}ms`
        )
      }
      if (this.options.onSnapshot) {
        for (const desk of desks) {
          await this.options.onSnapshot(desk)
        }
      }
      await this.options.onCycleComplete?.({ success: true, desks })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const cause = error instanceof Error && error.cause ? ` (cause: ${String(error.cause)})` : ''
      this.options.logger?.error?.(`[DeskPoller] tick failed: ${message}${cause}`)
      await this.options.onCycleComplete?.({ success: false, error })
    } finally {
      this.scheduleNext(this.options.intervalMs ?? 5000)
    }
  }
}
