import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { client } from '@/lib/api/client'
import { UserProfileMenu } from '@/components/home/user-profile-menu'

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

export const Route = createFileRoute('/analytics')({
  component: AnalyticsPage,
})

function AnalyticsPage() {
  const analyticsQuery = useQuery<AnalyticsResponse>({
    queryKey: ['analytics-desks'],
    queryFn: async () => {
      const response = await client.api.desks['analytics/desks-summary'].$get()
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load analytics')
      }
      return result as AnalyticsResponse
    },
  })

  const data = analyticsQuery.data?.summary ?? []
  const totals = data.reduce(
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

  return (
    <div className="relative min-h-screen bg-muted/30">
      <div className="absolute top-4 right-4 z-10">
        <UserProfileMenu />
      </div>
      <div className="max-w-6xl mx-auto py-10 px-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-foreground">Analytics</h1>
            <p className="text-sm text-muted-foreground">
              High-level health and usage of desks (last 24 hours).
            </p>
          </div>
          <Link to="/desks" className="text-sm text-primary hover:underline">
            ← Back to Desk Telemetry
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Collisions (24h)</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">{totals.collisions}</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Commands (24h)</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">
              {totals.commandsSucceeded} ✓ / {totals.commandsFailed} ✕
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Avg. uptime (24h)</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">
              {typeof avgUptime === 'number' ? `${avgUptime}%` : '—'}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Desks overview (last 24h)</CardTitle>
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
                  <th className="py-2 pr-4 font-medium">Uptime</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr key={row.deskId} className="border-t border-border/40">
                    <td className="py-2 pr-4 font-mono text-sm">{row.deskId}</td>
                    <td className="py-2 pr-4">{row.collisions24h}</td>
                    <td className="py-2 pr-4">{row.commandsTotal}</td>
                    <td className="py-2 pr-4 text-green-700">{row.commandsSucceeded}</td>
                    <td className="py-2 pr-4 text-red-700">{row.commandsFailed}</td>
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
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
