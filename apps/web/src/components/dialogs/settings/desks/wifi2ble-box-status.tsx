import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { DeskStatusResponse } from '@desk-manager/shared'

type WiFi2BleBoxStatusProps = {
  status?: DeskStatusResponse
  hasOrganization: boolean
}

export function WiFi2BleBoxStatus({ status, hasOrganization }: WiFi2BleBoxStatusProps) {
  const lastSyncedText = status?.lastSyncedAt
    ? new Date(status.lastSyncedAt).toLocaleString()
    : 'Never'

  const statusBadgeVariant =
    status?.status === 'connected'
      ? 'secondary'
      : status?.status === 'polling'
        ? 'default'
        : status?.status === 'error'
          ? 'destructive'
          : 'outline'

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-sm">WiFi2BLE Box Status</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!hasOrganization && (
          <p className="text-sm text-muted-foreground">
            Join or create an organization to configure a WiFi2BLE endpoint.
          </p>
        )}

        {hasOrganization && (
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Status</p>
              <Badge variant={statusBadgeVariant} className="mt-1">
                {status?.status ? status.status.replace('_', ' ') : 'not_configured'}
              </Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Last synced</p>
              <p className="text-sm font-medium mt-1">{lastSyncedText}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Desks tracked</p>
              <p className="text-sm font-medium mt-1">{status?.deskCount ?? 0}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Endpoint</p>
              <p className="text-sm font-medium mt-1 truncate">
                {status?.wifiBleBoxUrl ?? 'Not configured'}
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
