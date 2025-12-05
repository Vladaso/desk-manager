import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { UserProfileMenu } from '@/components/home/user-profile-menu'
import { cn } from '@/lib/utils'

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

type DeskUsageStatsResponse = {
  since: string
  days: number
  desks: Array<{
    deskId: string
    sitMinutes: number
    standMinutes: number
  }>
  daily: Array<{
    date: string
    sitMinutes: number
    standMinutes: number
  }>
}

type HealthLevel = 'healthy' | 'warning' | 'critical'

export const Route = createFileRoute('/analytics')({
  component: AnalyticsPage,
})

function classifyHealth(row: DeskSummary): HealthLevel {
  const failures = row.commandsFailed
  const collisionCount = row.collisions24h
  const uptime = row.uptimePct ?? 1
  const failureRate =
    row.commandsTotal > 0 ? row.commandsFailed / row.commandsTotal : 0

  if (failures >= 3 || collisionCount >= 3 || failureRate > 0.2 || uptime < 0.9) {
    return 'critical'
  }

  if (failures >= 1 || collisionCount >= 1 || failureRate > 0.05 || uptime < 0.98) {
    return 'warning'
  }

  return 'healthy'
}

function AnalyticsPage() {
  const [hours, setHours] = useState<number>(24)
  const [healthFilter, setHealthFilter] = useState<HealthLevel | 'all'>('all')

  const analyticsQuery = useQuery<AnalyticsResponse>({
    queryKey: ['analytics-desks', hours],
    queryFn: async () => {
      const url = `${import.meta.env.VITE_BACKEND_URL as string}/api/desks/analytics/desks-summary?hours=${hours}`
      const response = await fetch(url, { credentials: 'include' })
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load analytics')
      }
      return result as AnalyticsResponse
    },
  })

  const myStatsQuery = useQuery<DeskUsageStatsResponse>({
    queryKey: ['me-desk-stats'],
    queryFn: async () => {
      const url = `${import.meta.env.VITE_BACKEND_URL as string}/api/me/desk-stats`
      const response = await fetch(url, { credentials: 'include' })
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load usage stats')
      }
      return result as DeskUsageStatsResponse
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

  const totals = dataWithHealth.reduce(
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
    totals.uptimeCount > 0
      ? Math.round((totals.uptimeSum / totals.uptimeCount) * 1000) / 10
      : null

  const myTotals = myStatsQuery.data?.desks.reduce(
    (acc, d) => {
      acc.sitMinutes += d.sitMinutes
      acc.standMinutes += d.standMinutes
      return acc
    },
    { sitMinutes: 0, standMinutes: 0 }
  )

  const topByCollisions = [...dataWithHealth]
    .filter((d) => d.collisions24h > 0)
    .sort((a, b) => b.collisions24h - a.collisions24h)
    .slice(0, 3)

  const topByFailures = [...dataWithHealth]
    .filter((d) => d.commandsFailed > 0)
    .sort((a, b) => b.commandsFailed - a.commandsFailed)
    .slice(0, 3)

  const topMostActive = [...dataWithHealth]
    .filter((d) => d.commandsTotal > 0)
    .sort((a, b) => b.commandsTotal - a.commandsTotal)
    .slice(0, 3)

  const totalDesks = dataWithHealth.length
  const criticalCount = dataWithHealth.filter((d) => d.health === 'critical').length
  const warningCount = dataWithHealth.filter((d) => d.health === 'warning').length

  const windowLabel = hours >= 24 ? `${hours / 24}d` : `${hours}h`

  return (
    <div className="relative min-h-screen bg-muted/30">
      <div className="absolute top-4 right-4 z-10">
        <UserProfileMenu />
      </div>
      <div className="max-w-6xl mx-auto py-10 px-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-foreground">Analytics</h1>
            <p className="text-sm text-muted-foreground">
              Health and usage of desks (last {windowLabel}).
            </p>
            {totalDesks > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {totalDesks} desks tracked, {criticalCount} critical, {warningCount} warning.
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Link to="/desks-3d" className="text-primary hover:underline">
              3D view
            </Link>
            <Link to="/desks" className="text-primary hover:underline">
              ← Back to Desk Telemetry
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
            <CardContent className="text-2xl font-semibold">
              {totals.collisions}
            </CardContent>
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
              <CardTitle className="text-sm">Avg. uptime ({windowLabel})</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">
              {typeof avgUptime === 'number' ? `${avgUptime}%` : '—'}
            </CardContent>
          </Card>
        </div>

        {myTotals && (myTotals.sitMinutes > 0 || myTotals.standMinutes > 0) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                My usage (last {myStatsQuery.data?.days ?? 7} days)
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-4 text-sm">
              <div>
                <span className="font-medium">Standing:</span>{' '}
                {myTotals.standMinutes} min
              </div>
              <div>
                <span className="font-medium">Sitting:</span>{' '}
                {myTotals.sitMinutes} min
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid md:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Most collisions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-xs">
              {topByCollisions.length === 0 && (
                <p className="text-muted-foreground">No collisions in this window.</p>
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
                <p className="text-muted-foreground">No failed commands in this window.</p>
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
                <p className="text-muted-foreground">No commands in this window.</p>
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
                    <td
                      colSpan={7}
                      className="py-4 text-center text-sm text-muted-foreground"
                    >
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
                        {row.health === 'critical' && (
                          <Badge variant="destructive">Critical</Badge>
                        )}
                        {row.health === 'warning' && (
                          <Badge variant="outline">Warning</Badge>
                        )}
                        {row.health === 'healthy' && (
                          <Badge variant="secondary">Healthy</Badge>
                        )}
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

