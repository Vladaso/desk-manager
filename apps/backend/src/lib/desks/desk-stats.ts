export type DeskTimeseriesSample = {
  occurredAt: Date | string
  positionMm: number | null
}

export type SitStandBucket = { sitMs: number; standMs: number }

export type SitStandComputation = {
  sitMs: number
  standMs: number
  perDay: Map<string, SitStandBucket>
}

export const DEFAULT_MAX_GAP_MS = 60 * 60 * 1000

export const toDayKey = (date: Date) => date.toISOString().slice(0, 10)

export const computeSitStandFromTimeseries = (
  rows: DeskTimeseriesSample[],
  thresholdMm: number,
  options: { maxGapMs?: number } = {}
): SitStandComputation => {
  const maxGapMs = options.maxGapMs ?? DEFAULT_MAX_GAP_MS
  const perDay = new Map<string, SitStandBucket>()

  if (rows.length < 2) {
    return { sitMs: 0, standMs: 0, perDay }
  }

  let sitMs = 0
  let standMs = 0

  for (let i = 0; i < rows.length - 1; i++) {
    const current = rows[i]
    const next = rows[i + 1]
    const currentDate = new Date(current.occurredAt)
    const nextDate = new Date(next.occurredAt)
    const dt = nextDate.getTime() - currentDate.getTime()
    if (dt <= 0) continue

    // Ignore extremely large gaps (desk offline / poller stopped).
    if (dt > maxGapMs) continue

    const position = current.positionMm ?? thresholdMm
    const dayKey = toDayKey(currentDate)
    const bucket = perDay.get(dayKey) ?? { sitMs: 0, standMs: 0 }

    if (position >= thresholdMm) {
      standMs += dt
      bucket.standMs += dt
    } else {
      sitMs += dt
      bucket.sitMs += dt
    }

    perDay.set(dayKey, bucket)
  }

  return { sitMs, standMs, perDay }
}

export const msToMinutesRounded = (ms: number) => Math.round(ms / 60000)
