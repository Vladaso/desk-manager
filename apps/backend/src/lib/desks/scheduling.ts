export const DEFAULT_DAILY_WINDOW_MS = 90_000

export const getDayToken = (date: Date) => date.toISOString().slice(0, 10)

export const parseTimeOfDay = (timeOfDay: string) => {
  const [hh, mm] = timeOfDay.split(':').map((v) => Number(v))
  return { hh, mm }
}

export const scheduledTimeForToday = (now: Date, timeOfDay: string) => {
  const { hh, mm } = parseTimeOfDay(timeOfDay)
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0)
}

export const isOneTimeScheduleDue = (now: Date, executeAt: Date) => {
  return executeAt.getTime() <= now.getTime()
}

export const isDailyScheduleDue = (params: {
  now: Date
  timeOfDay: string
  alreadyRanToken?: string | null
  windowMs?: number
}) => {
  const { now, timeOfDay, alreadyRanToken, windowMs = DEFAULT_DAILY_WINDOW_MS } = params
  const todayToken = getDayToken(now)
  if (alreadyRanToken === todayToken) return false

  const scheduled = scheduledTimeForToday(now, timeOfDay)
  return Math.abs(now.getTime() - scheduled.getTime()) <= windowMs
}
