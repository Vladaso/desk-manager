import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { UserProfileMenu } from '@/components/home/user-profile-menu'
import { cn } from '@/lib/utils'
import * as React from 'react'
import { client } from '@/lib/api/client'

type DeskSummary = {
  deskId: string
  collisions24h: number
  commandsTotal: number
  commandsSucceeded: number
  commandsFailed: number
  uptimePct: number | null
}

type AnalyticsResponse = {
  summary: DeskSummary[]
  since: string
}

type EnvironmentAnalyticsResponse = {
  since: string
  bucketMinutes: number
  series: Array<{
    at: string
    temperature: number | null
    humidity: number | null
    light: number | null
    samples: number
  }>
}

type SitStandOrgResponse = {
  since: string
  hours: number
  totals: { sitMinutes: number; standMinutes: number }
  daily: Array<{ date: string; sitMinutes: number; standMinutes: number }>
}

type HealthLevel = 'healthy' | 'warning' | 'critical'

export const Route = createFileRoute('/analytics')({
  component: AnalyticsPage,
})

function classifyHealth(row: DeskSummary): HealthLevel {
  const failures = row.commandsFailed
  const collisionCount = row.collisions24h
  const uptime = row.uptimePct ?? 1
  const failureRate = row.commandsTotal > 0 ? row.commandsFailed / row.commandsTotal : 0

  if (failures >= 3 || collisionCount >= 3 || failureRate > 0.2 || uptime < 0.9) {
    return 'critical'
  }

  if (failures >= 1 || collisionCount >= 1 || failureRate > 0.05 || uptime < 0.98) {
    return 'warning'
  }

  return 'healthy'
}

function formatMinutesHM(totalMinutes: number) {
  const mins = Math.max(0, Math.round(totalMinutes))
  const h = Math.floor(mins / 60)
  const m = mins % 60

  if (h <= 0) return `${m}min`
  if (m <= 0) return `${h}h`
  return `${h}h${m}min`
}

function AnalyticsPage() {
  const [hours, setHours] = useState<number>(24)
  const [healthFilter, setHealthFilter] = useState<HealthLevel | 'all'>('all')

  const analyticsQuery = useQuery<AnalyticsResponse>({
    queryKey: ['analytics-desks', hours],
    queryFn: async () => {
      const response = await client.api.desks.analytics['desks-summary'].$get({
        query: { hours: hours.toString() },
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load analytics')
      }
      return result as AnalyticsResponse
    },
  })

  const envQuery = useQuery<EnvironmentAnalyticsResponse>({
    queryKey: ['analytics-env', hours],
    queryFn: async () => {
      const response = await client.api.desks.analytics.environment.$get({
        query: { hours: hours.toString() },
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(
          (result as { message?: string }).message ?? 'Failed to load environment analytics'
        )
      }
      return result as EnvironmentAnalyticsResponse
    },
  })

  const sitStandOrgQuery = useQuery<SitStandOrgResponse>({
    queryKey: ['analytics-sit-stand', hours],
    queryFn: async () => {
      const response = await client.api.desks.analytics['sit-stand'].$get({
        query: { hours: hours.toString() },
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(
          (result as { message?: string }).message ?? 'Failed to load sit/stand analytics'
        )
      }
      return result as SitStandOrgResponse
    },
  })

  const dataWithHealth = useMemo(() => {
    const base = analyticsQuery.data?.summary ?? []
    return base.map((row) => ({
      ...row,
      health: classifyHealth(row),
    }))
  }, [analyticsQuery.data])

  const filteredData =
    healthFilter === 'all'
      ? dataWithHealth
      : dataWithHealth.filter((row) => row.health === healthFilter)

  const totals = filteredData.reduce(
    (acc, d) => {
      acc.collisions += d.collisions24h
      acc.commands += d.commandsTotal
      acc.commandsFailed += d.commandsFailed
      acc.commandsSucceeded += d.commandsSucceeded
      if (typeof d.uptimePct === 'number') {
        acc.uptimeSum += d.uptimePct
        acc.uptimeCount += 1
      }
      return acc
    },
    {
      collisions: 0,
      commands: 0,
      commandsSucceeded: 0,
      commandsFailed: 0,
      uptimeSum: 0,
      uptimeCount: 0,
    }
  )

  const avgUptime =
    totals.uptimeCount > 0 ? Math.round((totals.uptimeSum / totals.uptimeCount) * 1000) / 10 : null

  // fix: top lists must also be scoped by health filter
  const topByCollisions = [...filteredData]
    .filter((d) => d.collisions24h > 0)
    .sort((a, b) => b.collisions24h - a.collisions24h)
    .slice(0, 3)

  const topByFailures = [...filteredData]
    .filter((d) => d.commandsFailed > 0)
    .sort((a, b) => b.commandsFailed - a.commandsFailed)
    .slice(0, 3)

  const topMostActive = [...filteredData]
    .filter((d) => d.commandsTotal > 0)
    .sort((a, b) => b.commandsTotal - a.commandsTotal)
    .slice(0, 3)

  const scopedCount = filteredData.length
  const scopedCritical = filteredData.filter((d) => d.health === 'critical').length
  const scopedWarning = filteredData.filter((d) => d.health === 'warning').length

  const windowLabel = hours >= 24 ? `${hours / 24}d` : `${hours}h`

  const orgSitStandTotals = sitStandOrgQuery.data?.totals ?? { sitMinutes: 0, standMinutes: 0 }
  const totalDeskCount = Math.max(1, dataWithHealth.length)
  const scopedDeskCount = Math.max(0, filteredData.length)
  const scopedRatio = healthFilter === 'all' ? 1 : scopedDeskCount / totalDeskCount

  const scopedSitStandTotals = {
    sitMinutes: Math.round(orgSitStandTotals.sitMinutes * scopedRatio),
    standMinutes: Math.round(orgSitStandTotals.standMinutes * scopedRatio),
  }

  return (
    <div className="relative min-h-screen bg-muted/30">
      <div className="absolute top-4 right-4 z-10">
        <UserProfileMenu />
      </div>

      <div className="max-w-6xl mx-auto py-10 px-6 space-y-6 lg:pt-10 pt-20">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-foreground">Analytics</h1>
            <p className="text-sm text-muted-foreground">
              Health and usage of desks (last {windowLabel}).
            </p>
            {scopedCount > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {scopedCount} desks tracked, {scopedCritical} critical, {scopedWarning} warning.
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Link to="/" className="text-primary hover:underline">
              ← Back to Home
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Time window:</span>
            {[6, 24, 72, 168].map((h) => (
              <button
                key={h}
                type="button"
                className={cn(
                  'rounded-full border px-2 py-0.5',
                  hours === h
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:bg-muted'
                )}
                onClick={() => setHours(h)}
              >
                {h < 24 ? `${h}h` : `${h / 24}d`}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Health filter:</span>
            {(['all', 'healthy', 'warning', 'critical'] as const).map((level) => (
              <button
                key={level}
                type="button"
                className={cn(
                  'rounded-full border px-2 py-0.5 capitalize',
                  healthFilter === level
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:bg-muted'
                )}
                onClick={() => setHealthFilter(level)}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        {analyticsQuery.isError && (
          <Card>
            <CardContent className="py-4 text-sm text-destructive">
              {(analyticsQuery.error as Error)?.message ?? 'Failed to load analytics.'}
            </CardContent>
          </Card>
        )}

        <div className="grid md:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Collisions ({windowLabel})</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">{totals.collisions}</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Commands ({windowLabel})</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">
              {totals.commandsSucceeded} ✓ / {totals.commandsFailed} ✗
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Average uptime ({windowLabel})</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">
              {typeof avgUptime === 'number' ? `${avgUptime}%` : '—'}
            </CardContent>
          </Card>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Most collisions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-xs">
              {topByCollisions.length === 0 && (
                <p className="text-muted-foreground">No collisions in this scope.</p>
              )}
              {topByCollisions.map((d) => (
                <div key={d.deskId} className="flex justify-between">
                  <span className="font-mono">{d.deskId}</span>
                  <span>{d.collisions24h}</span>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Most command failures</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-xs">
              {topByFailures.length === 0 && (
                <p className="text-muted-foreground">No failed commands in this scope.</p>
              )}
              {topByFailures.map((d) => (
                <div key={d.deskId} className="flex justify-between">
                  <span className="font-mono">{d.deskId}</span>
                  <span>{d.commandsFailed}</span>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Most active desks</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-xs">
              {topMostActive.length === 0 && (
                <p className="text-muted-foreground">No commands in this scope.</p>
              )}
              {topMostActive.map((d) => (
                <div key={d.deskId} className="flex justify-between">
                  <span className="font-mono">{d.deskId}</span>
                  <span>{d.commandsTotal}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          <EnvironmentMetricCard
            title="Temperature (°C)"
            windowLabel={windowLabel}
            values={envQuery.data?.series?.map((p) => p.temperature) ?? []}
            isLoading={envQuery.isLoading}
            isError={envQuery.isError}
            errorMessage={(envQuery.error as Error)?.message}
            colorClassName="text-orange-500"
          />

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                Employee Position Analytics (last {windowLabel})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {sitStandOrgQuery.isError ? (
                <p className="text-sm text-destructive">
                  {(sitStandOrgQuery.error as Error)?.message ??
                    'Failed to load sit/stand analytics.'}
                </p>
              ) : (
                <SitStandAnalyticsCard
                  sitMinutes={scopedSitStandTotals.sitMinutes}
                  standMinutes={scopedSitStandTotals.standMinutes}
                  isLoading={sitStandOrgQuery.isLoading}
                  windowLabel={windowLabel}
                  employeeCount={Math.max(1, filteredData.length)}
                />
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          <EnvironmentMetricCard
            title="Humidity (%)"
            windowLabel={windowLabel}
            values={envQuery.data?.series?.map((p) => p.humidity) ?? []}
            isLoading={envQuery.isLoading}
            isError={envQuery.isError}
            errorMessage={(envQuery.error as Error)?.message}
            colorClassName="text-sky-500"
          />

          <EnvironmentMetricCard
            title="Light"
            windowLabel={windowLabel}
            values={envQuery.data?.series?.map((p) => p.light) ?? []}
            isLoading={envQuery.isLoading}
            isError={envQuery.isError}
            errorMessage={(envQuery.error as Error)?.message}
            colorClassName="text-amber-400"
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Desks overview (last {windowLabel})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Desk</th>
                  <th className="py-2 pr-4 font-medium">Collisions</th>
                  <th className="py-2 pr-4 font-medium">Commands</th>
                  <th className="py-2 pr-4 font-medium">Success</th>
                  <th className="py-2 pr-4 font-medium">Failed</th>
                  <th className="py-2 pr-4 font-medium">Health</th>
                  <th className="py-2 pr-4 font-medium">Uptime</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.length === 0 && !analyticsQuery.isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-sm text-muted-foreground">
                      No activity in the selected window. Try issuing some commands first.
                    </td>
                  </tr>
                ) : (
                  filteredData.map((row) => (
                    <tr key={row.deskId} className="border-t border-border/40">
                      <td className="py-2 pr-4 font-mono text-sm">{row.deskId}</td>
                      <td className="py-2 pr-4">{row.collisions24h}</td>
                      <td className="py-2 pr-4">{row.commandsTotal}</td>
                      <td className="py-2 pr-4 text-green-700">{row.commandsSucceeded}</td>
                      <td className="py-2 pr-4 text-red-700">{row.commandsFailed}</td>
                      <td className="py-2 pr-4">
                        {row.health === 'critical' && <Badge variant="destructive">Critical</Badge>}
                        {row.health === 'warning' && <Badge variant="outline">Warning</Badge>}
                        {row.health === 'healthy' && <Badge variant="secondary">Healthy</Badge>}
                      </td>
                      <td className="py-2 pr-4">
                        {typeof row.uptimePct === 'number' ? (
                          <Badge variant={row.uptimePct > 0.9 ? 'secondary' : 'outline'}>
                            {Math.round(row.uptimePct * 1000) / 10}%
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function EnvironmentMetricCard(props: {
  title: string
  windowLabel: string
  values: Array<number | null>
  isLoading: boolean
  isError: boolean
  errorMessage?: string
  colorClassName?: string
}) {
  const numeric = props.values.filter((v): v is number => typeof v === 'number')
  const min = numeric.length ? Math.min(...numeric) : 0
  const max = numeric.length ? Math.max(...numeric) : 0
  const last = [...props.values].reverse().find((v) => typeof v === 'number') ?? null

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm">
            {props.title} (last {props.windowLabel})
          </CardTitle>
          <span className={cn('text-sm font-medium', props.colorClassName)}>
            {typeof last === 'number' ? last.toFixed(1) : '—'}
          </span>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col items-center justify-center h-full">
        {props.isError && (
          <p className="text-sm text-destructive">{props.errorMessage ?? 'Failed to load data.'}</p>
        )}
        {!props.isLoading && !props.isError && props.values.length === 0 && (
          <p className="text-sm text-muted-foreground">No data available.</p>
        )}
        {!props.isError && props.values.length > 0 && (
          <>
            <SimpleLineChart
              values={props.values}
              min={min}
              max={max}
              title={props.title}
              formatY={(v) => v.toFixed(1)}
              colorClassName={props.colorClassName}
            />
            <div className="mt-2 text-[11px] text-muted-foreground">
              {numeric.length
                ? `min ${min.toFixed(1)} • max ${max.toFixed(1)}`
                : 'no numeric values'}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function SimpleLineChart(props: {
  values: Array<number | null>
  min: number
  max: number
  title?: string
  formatY?: (v: number) => string
  colorClassName?: string
}) {
  const { values } = props
  const colorClassName = props.colorClassName ?? 'text-primary'
  const [hoverIndex, setHoverIndex] = React.useState<number | null>(null)

  const w = 320
  const h = 120
  const padL = 36
  const padR = 10
  const padT = 10
  const padB = 22

  const formatY = props.formatY ?? ((v: number) => v.toFixed(1))
  const title = props.title?.trim() ? props.title : 'Metric line chart'

  const numeric = values
    .map((v, i) => ({ v, i }))
    .filter((p): p is { v: number; i: number } => typeof p.v === 'number')

  if (numeric.length === 0) {
    return (
      <div className="h-[120px] flex items-center justify-center text-xs text-muted-foreground">
        No data
      </div>
    )
  }

  const min = props.min
  const max = props.max
  const range = max - min || 1

  const xForIndex = (i: number) => padL + (i * (w - padL - padR)) / Math.max(1, values.length - 1)
  const yForValue = (v: number) => padT + (h - padT - padB) * (1 - (v - min) / range)

  let d = ''
  let started = false
  for (let i = 0; i < values.length; i++) {
    const v = values[i]
    if (typeof v !== 'number') {
      started = false
      continue
    }
    const x = xForIndex(i)
    const y = yForValue(v)
    d += `${started ? 'L' : 'M'} ${x.toFixed(2)} ${y.toFixed(2)} `
    started = true
  }

  const yTicks = [
    { label: formatY(max), value: max },
    { label: formatY((min + max) / 2), value: (min + max) / 2 },
    { label: formatY(min), value: min },
  ]

  const onMove: React.MouseEventHandler<SVGSVGElement> = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const clamped = Math.max(padL, Math.min(w - padR, (x / rect.width) * w))
    const idx = Math.round(((clamped - padL) / (w - padL - padR)) * (values.length - 1))
    setHoverIndex(Math.max(0, Math.min(values.length - 1, idx)))
  }

  const onLeave: React.MouseEventHandler<SVGSVGElement> = () => setHoverIndex(null)

  const hoverValue =
    hoverIndex !== null && typeof values[hoverIndex] === 'number'
      ? (values[hoverIndex] as number)
      : null

  const hoverX = hoverIndex !== null ? xForIndex(hoverIndex) : null
  const hoverY = hoverValue !== null ? yForValue(hoverValue) : null

  return (
    <svg
      width="100%"
      viewBox={`0 0 ${w} ${h}`}
      className="block"
      role="img"
      aria-label={title}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      <title>{title}</title>

      {yTicks.map((t) => (
        <line
          key={t.label}
          x1={padL}
          x2={w - padR}
          y1={yForValue(t.value)}
          y2={yForValue(t.value)}
          className="stroke-border"
          strokeWidth="1"
          opacity="0.6"
        />
      ))}

      <line x1={padL} x2={padL} y1={padT} y2={h - padB} className="stroke-border" strokeWidth="1" />
      <line
        x1={padL}
        x2={w - padR}
        y1={h - padB}
        y2={h - padB}
        className="stroke-border"
        strokeWidth="1"
      />

      {yTicks.map((t) => (
        <text
          key={t.label}
          x={padL - 6}
          y={yForValue(t.value) + 4}
          textAnchor="end"
          className="fill-muted-foreground"
          fontSize="10"
        >
          {t.label}
        </text>
      ))}

      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" className={colorClassName} />

      {hoverIndex !== null && hoverX !== null && hoverY !== null && (
        <>
          <line
            x1={hoverX}
            x2={hoverX}
            y1={padT}
            y2={h - padB}
            className="stroke-border"
            strokeWidth="1"
            opacity="0.7"
          />
          <circle cx={hoverX} cy={hoverY} r="3" className={cn('fill-current', colorClassName)} />

          {hoverValue !== null && (
            <>
              <rect
                x={Math.min(w - 110, hoverX + 8)}
                y={Math.max(6, hoverY - 18)}
                width="102"
                height="18"
                rx="6"
                className="fill-background stroke-border"
                strokeWidth="1"
              />
              <text
                x={Math.min(w - 110, hoverX + 8) + 8}
                y={Math.max(6, hoverY - 18) + 12}
                className="fill-foreground"
                fontSize="11"
              >
                {formatY(hoverValue)}
              </text>
            </>
          )}
        </>
      )}
    </svg>
  )
}

function SitStandAnalyticsCard(props: {
  sitMinutes: number
  standMinutes: number
  isLoading: boolean
  windowLabel: string
  employeeCount: number
}) {
  if (props.isLoading) {
    return <div className="text-sm text-muted-foreground">Loading sit/stand data...</div>
  }

  const { sitMinutes, standMinutes, employeeCount } = props
  const totalMinutes = sitMinutes + standMinutes

  if (totalMinutes <= 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No sit/stand data available for the selected filters.
      </p>
    )
  }

  const avgSit = sitMinutes / Math.max(1, employeeCount)
  const avgStand = standMinutes / Math.max(1, employeeCount)
  const avgTotal = Math.max(1, avgSit + avgStand)

  const standPct = Math.round((avgStand / avgTotal) * 100)
  const sitPct = 100 - standPct

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="rounded-lg border border-border bg-background p-4">
          <div className="text-xs text-muted-foreground">
            Average standing (last {props.windowLabel})
          </div>
          <div className="mt-1 text-3xl font-semibold text-green-700">
            {formatMinutesHM(avgStand)}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-background p-4">
          <div className="text-xs text-muted-foreground">
            Average sitting (last {props.windowLabel})
          </div>
          <div className="mt-1 text-3xl font-semibold text-green-700">
            {formatMinutesHM(avgSit)}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-background p-4">
        <div className="text-sm font-medium text-muted-foreground">Distribution</div>

        <div className="mt-3 grid md:grid-cols-2 gap-6 items-center">
          <div className="flex items-center justify-center">
            <DonutSplit
              standPct={standPct}
              sitPct={sitPct}
              centerTop={`${standPct}%`}
              centerBottom="Standing"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-green-600" />
              <div className="flex-grow text-sm text-muted-foreground">Standing</div>
              <div className="text-sm font-semibold">{standPct}%</div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-gray-300" />
              <div className="flex-grow text-sm text-muted-foreground">Sitting</div>
              <div className="text-sm font-semibold">{sitPct}%</div>
            </div>

            <div className="pt-4 mt-2 border-t">
              <div className="text-sm text-muted-foreground mb-1">
                Average total time (last {props.windowLabel})
              </div>
              <div className="font-semibold text-xl">{formatMinutesHM(avgTotal)}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                Averaged across {employeeCount} tracked units.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function DonutSplit(props: {
  standPct: number
  sitPct: number
  centerTop: string
  centerBottom: string
  size?: number
  stroke?: number
}) {
  const size = props.size ?? 180
  const stroke = props.stroke ?? 22

  const standPct = Math.max(0, Math.min(100, Math.round(props.standPct)))
  const sitPct = Math.max(0, Math.min(100, Math.round(props.sitPct)))

  const cx = size / 2
  const cy = size / 2
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r

  const standLen = (c * standPct) / 100
  const sitLen = (c * sitPct) / 100

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" role="img">
      <title>Position split</title>

      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        className="text-muted"
        opacity="0.25"
      />

      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        className="text-gray-300"
        strokeDasharray={`${sitLen} ${c}`}
        strokeDashoffset={-standLen}
        strokeLinecap="butt"
        transform={`rotate(-90 ${cx} ${cy})`}
      />

      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        className="text-green-600"
        strokeDasharray={`${standLen} ${c}`}
        strokeDashoffset={0}
        strokeLinecap="round"
        transform={`rotate(-90 ${cx} ${cy})`}
      />

      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central">
        <tspan x={cx} dy="-0.4em" fontSize="28" fontWeight="700" className="fill-foreground">
          {props.centerTop}
        </tspan>
        <tspan x={cx} dy="1.4em" fontSize="14" className="fill-muted-foreground">
          {props.centerBottom}
        </tspan>
      </text>
    </svg>
  )
}
