import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authClient } from '@/lib/auth/client'
import { client } from '@/lib/api/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { RefreshCw, ServerCog, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useState } from 'react'
import { UserProfileMenu } from '@/components/home/user-profile-menu'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'

const backendBaseUrl = (import.meta.env.VITE_BACKEND_URL as string) ?? ''

type DeskCommandSummary = {
  id: string
  deskId: string
  status: string
  payload?: Record<string, unknown>
  createdAt: string
}

type DeskEventSummary = {
  id: string
  deskId: string
  type: string
  payload?: Record<string, unknown>
  occurredAt: string
}

type DeskMetadata = {
  deskId: string
  minHeightMm?: number
  maxHeightMm?: number
  nominalSpeedMms?: number
  capabilities?: Record<string, unknown>
  sensors?: Record<string, unknown>
}

type DeskTwinResponse = {
  deskId: string
  assignedTo?: Array<{ id: string; name: string; email?: string; role?: string }>
  reported: {
    positionMm: number
    speedMms: number
    status: string
    flags?: Record<string, boolean>
    usage?: {
      activationsCounter?: number
      sitStandCounter?: number
    }
    lastErrors?: Array<{ time_s: number; errorCode: number }>
    online: boolean
  }
  desired?: {
    positionMm?: number
    source: string
    priority: number
    requestedAt: string
    commandId?: string
    holdUntil?: string
  }
  version: number
  updatedAt: string
  metadata?: DeskMetadata | null
  latestCommand?: DeskCommandSummary | null
  latestEvent?: DeskEventSummary | null
}

const EVENT_VALIDITY_MS = 10 * 60 * 1000

type DeskListResponse = {
  desks: DeskTwinResponse[]
}

type OrganizationMember = {
  id: string
  name: string
  email: string
  role: string
}

type DeskStatusResponse = {
  configured: boolean
  wifiBleBoxUrl?: string | null
  lastSyncedAt?: string | null
  status?: string | null
  polling?: boolean
  deskCount?: number
}

export const Route = createFileRoute('/desks')({
  component: DesksPage,
})

function DesksPage() {
  const { data: session } = authClient.useSession()
  const queryClient = useQueryClient()
  const [commandDrafts, setCommandDrafts] = useState<Record<string, string>>({})
  const [assignModalDeskId, setAssignModalDeskId] = useState<string | null>(null)
  const [assignUserInput, setAssignUserInput] = useState('')
  const organizationId = session?.user.organization?.id ?? null

  const MIN_HEIGHT_DEFAULT = 680
  const MAX_HEIGHT_DEFAULT = 1320

  const updateCommandDraft = (deskId: string, value: string) => {
    setCommandDrafts((prev) => ({
      ...prev,
      [deskId]: value,
    }))
  }

  const handleCommandSubmit = async (deskId: string, minHeight: number, maxHeight: number) => {
    const draft = commandDrafts[deskId] ?? ''
    const target = Number(draft)
    if (Number.isNaN(target)) {
      toast.error('Please enter a numeric height')
      return
    }
    if (target < minHeight || target > maxHeight) {
      toast.error(`Value must be between ${minHeight} and ${maxHeight} mm`)
      return
    }

    await moveDeskMutation.mutateAsync({
      deskId,
      positionMm: target,
    })
    setCommandDrafts((prev) => ({ ...prev, [deskId]: '' }))
  }

  const showEventDetails = (event?: DeskEventSummary) => {
    if (!event) {
      return
    }
    const occurredAtText = new Date(event.occurredAt).toLocaleString()
    const payloadText = event.payload ? JSON.stringify(event.payload, null, 2) : 'No payload'
    toast(`Event ${event.type} at ${occurredAtText}\nPayload:\n${payloadText}`, {
      icon: <AlertTriangle className="text-destructive" />,
    })
  }

  const deskStatusQuery = useQuery<DeskStatusResponse>({
    queryKey: ['deskStatus', organizationId],
    queryFn: async () => {
      const response = await client.api.desks.status.$get()
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load status')
      }
      return result as DeskStatusResponse
    },
    enabled: !!organizationId,
  })

  const desksQuery = useQuery<DeskListResponse>({
    queryKey: ['desks', organizationId],
    queryFn: async () => {
      const response = await client.api.desks.$get()
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load desks')
      }
      return result as DeskListResponse
    },
    enabled: !!organizationId,
  })

  const membersQuery = useQuery<OrganizationMember[]>({
    queryKey: ['organizationMembers', organizationId],
    queryFn: async () => {
      const response = await client.api.organizations.members.$get()
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load members')
      }
      return result as OrganizationMember[]
    },
    enabled: !!organizationId,
  })

  const moveDeskMutation = useMutation({
    mutationFn: async (params: { deskId: string; positionMm: number }) => {
      const response = await fetch(
        `${backendBaseUrl}/api/desks/${encodeURIComponent(params.deskId)}/move`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ positionMm: params.positionMm }),
        }
      )
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to send command')
      }
      return result
    },
    onSuccess: () => {
      if (organizationId) {
        queryClient.invalidateQueries({ queryKey: ['desks', organizationId] })
        queryClient.invalidateQueries({ queryKey: ['deskStatus', organizationId] })
      }
      toast.success('Move command queued')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to send move command')
    },
  })

  const manualSyncMutation = useMutation({
    mutationFn: async () => {
      const response = await client.api.desks.sync.$post()
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to sync desks')
      }
      return result
    },
    onSuccess: () => {
      if (organizationId) {
        queryClient.invalidateQueries({ queryKey: ['deskStatus', organizationId] })
        queryClient.invalidateQueries({ queryKey: ['desks', organizationId] })
      }
      toast.success('Desk sync triggered')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to sync desks')
    },
  })

  const assignDeskMutation = useMutation({
    mutationFn: async (params: { deskId: string; userId: string; role?: string }) => {
      const response = await fetch(
        `${backendBaseUrl}/api/desks/${encodeURIComponent(params.deskId)}/assign`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: params.userId, role: params.role }),
        }
      )
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to assign user')
      }
      return result
    },
    onSuccess: () => {
      if (organizationId) {
        queryClient.invalidateQueries({ queryKey: ['desks', organizationId] })
      }
      toast.success('User assigned to desk')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to assign user')
    },
  })

  const unassignDeskMutation = useMutation({
    mutationFn: async (params: { deskId: string; userId: string }) => {
      const response = await fetch(
        `${backendBaseUrl}/api/desks/${encodeURIComponent(params.deskId)}/unassign`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: params.userId }),
        }
      )
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to unassign user')
      }
      return result
    },
    onSuccess: () => {
      if (organizationId) {
        queryClient.invalidateQueries({ queryKey: ['desks', organizationId] })
      }
      toast.success('User removed from desk')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to unassign user')
    },
  })

  const status = deskStatusQuery.data
  const desks = desksQuery.data?.desks ?? []
  const isAssignDialogOpen = Boolean(assignModalDeskId)
  const selectedDesk = desks.find((desk) => desk.deskId === assignModalDeskId)
  const selectedAssignments = selectedDesk?.assignedTo ?? []
  const assignedUserIds = new Set(selectedAssignments.map((assignment) => assignment.id))
  const filteredMembers = (membersQuery.data ?? []).filter((member) => {
    const query = assignUserInput.trim().toLowerCase()
    const matchesQuery =
      !query ||
      member.name.toLowerCase().includes(query) ||
      member.email.toLowerCase().includes(query)
    return matchesQuery && !assignedUserIds.has(member.id)
  })

  const closeAssignDialog = () => {
    setAssignModalDeskId(null)
    setAssignUserInput('')
  }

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

  const canSync = Boolean(status?.configured)

  const settingsPanel = (
    <div className="absolute top-4 right-4 z-10">
      <UserProfileMenu />
    </div>
  )

  return (
    <div className="relative min-h-screen bg-muted/30">
      {settingsPanel}
      <div className="max-w-6xl mx-auto py-10 px-6 space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-foreground">Desk Telemetry</h1>
            <p className="text-sm text-muted-foreground">
              Monitor WiFi2BLE synchronization status and ingested desk data.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => desksQuery.refetch()}
              disabled={desksQuery.isFetching}
            >
              <RefreshCw className={cn('h-4 w-4 mr-2', desksQuery.isFetching && 'animate-spin')} />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => manualSyncMutation.mutateAsync().catch(() => undefined)}
              disabled={!canSync || manualSyncMutation.isPending}
            >
              <ServerCog className="h-4 w-4 mr-2" />
              Sync Now
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">WiFi2BLE Box Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!session?.user.organization && (
              <p className="text-sm text-muted-foreground">
                Join or create an organization to configure a WiFi2BLE endpoint.
              </p>
            )}

            {session?.user.organization && (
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

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Desk Inventory</CardTitle>
          </CardHeader>
          <CardContent>
            {!canSync && desks.length === 0 && (
              <div className="text-sm text-muted-foreground">
                Configure a WiFi2BLE URL in Settings to start ingesting desks.
              </div>
            )}

            {canSync && desks.length === 0 && (
              <div className="text-sm text-muted-foreground">
                No desks have been synced yet. Trigger a sync to fetch them from the simulator.
              </div>
            )}

            {desks.length > 0 && (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-2 pr-4 font-medium">Desk</th>
                      <th className="py-2 pr-4 font-medium">Position (mm)</th>
                      <th className="py-2 pr-4 font-medium">Status</th>
                      <th className="py-2 pr-4 font-medium">Online</th>
                      <th className="py-2 pr-4 font-medium">Desired</th>
                      <th className="py-2 pr-4 font-medium">Last error</th>
                      <th className="py-2 font-medium">Updated</th>
                      <th className="py-2 font-medium">Assignment</th>
                      <th className="py-2 font-medium">Command</th>
                    </tr>
                  </thead>
                  <tbody>
                    {desks.map((deskItem) => {
                      const { reported, desired } = deskItem
                      const metadata = deskItem.metadata
                      const minHeight = metadata?.minHeightMm ?? MIN_HEIGHT_DEFAULT
                      const maxHeight = metadata?.maxHeightMm ?? MAX_HEIGHT_DEFAULT
                      const progressValue = Math.max(
                        0,
                        Math.min(
                          1,
                          (reported.positionMm - minHeight) / Math.max(1, maxHeight - minHeight)
                        )
                      )
                      const lastError = reported.lastErrors?.[0]?.errorCode
                      const desiredText = desired?.positionMm
                        ? `${desired.positionMm} mm (${desired.source})`
                        : '\u2014'
                      const assignments = deskItem.assignedTo ?? []
                      const isActiveCommand = Boolean(desired?.commandId)
                      const recentEvent =
                        deskItem.latestEvent &&
                        Date.now() - new Date(deskItem.latestEvent.occurredAt).getTime() <=
                          EVENT_VALIDITY_MS
                          ? deskItem.latestEvent
                          : undefined
                      return (
                        <tr
                          key={deskItem.deskId}
                          className={cn(
                            'border-t border-border/50 transition-colors',
                            isActiveCommand && 'border-amber-400 bg-amber-50/40'
                          )}
                        >
                          <td className="py-3 pr-4">
                            <div className="font-medium">{deskItem.deskId}</div>
                            <p className="text-xs text-muted-foreground">
                              Activations: {reported.usage?.activationsCounter ?? 0}
                            </p>
                          </td>
                          <td className="py-3 pr-4">{reported.positionMm}</td>
                          <td className="py-3 pr-4">
                            <Badge variant="outline">{reported.status}</Badge>
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 text-xs font-medium',
                                reported.online ? 'text-green-600' : 'text-muted-foreground'
                              )}
                            >
                              <span
                                className={cn(
                                  'h-2 w-2 rounded-full',
                                  reported.online ? 'bg-green-500' : 'bg-muted-foreground'
                                )}
                              />
                              {reported.online ? 'Online' : 'Offline'}
                            </span>
                          </td>
                          <td className="py-3 pr-4">{desiredText}</td>
                          <td className="py-3 pr-4">{lastError ?? '\u2014'}</td>
                          <td className="py-3 text-muted-foreground">
                            {deskItem.updatedAt
                              ? new Date(deskItem.updatedAt).toLocaleString()
                              : '\u2014'}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2">
                              <Avatar className="h-8 w-8">
                                <AvatarFallback>
                                  {assignments[0]?.name?.[0]?.toUpperCase() ?? '?'}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <div className="text-sm font-medium">
                                  {assignments[0]?.name ?? 'Unassigned'}
                                </div>
                                {assignments.length > 1 && (
                                  <div className="text-[11px] text-muted-foreground">
                                    +{assignments.length - 1} more
                                  </div>
                                )}
                              </div>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="ml-auto"
                                onClick={() => setAssignModalDeskId(deskItem.deskId)}
                              >
                                Assign
                              </Button>
                            </div>
                          </td>
                          <td className="py-3 min-w-[240px]">
                            <div className="flex flex-col gap-2">
                              <div className="flex flex-wrap gap-2">
                                <input
                                  type="number"
                                  min={minHeight}
                                  max={maxHeight}
                                  value={commandDrafts[deskItem.deskId] ?? ''}
                                  onChange={(event) =>
                                    updateCommandDraft(deskItem.deskId, event.target.value)
                                  }
                                  className="h-8 w-24 rounded border border-border px-2 text-sm"
                                  placeholder={`${minHeight}-${maxHeight}`}
                                />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={
                                    !canSync ||
                                    moveDeskMutation.isPending ||
                                    !(commandDrafts[deskItem.deskId] ?? '').length
                                  }
                                  onClick={() =>
                                    handleCommandSubmit(deskItem.deskId, minHeight, maxHeight)
                                  }
                                >
                                  Apply
                                </Button>
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Latest command:{' '}
                                <span className="font-mono text-foreground">
                                  {deskItem.latestCommand?.status ?? 'idle'}
                                </span>
                              </div>
                              <div className="text-[10px] uppercase text-muted-foreground">
                                Height
                              </div>
                              <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                  className="h-full bg-slate-900 transition-all"
                                  style={{ width: `${progressValue * 100}%` }}
                                />
                              </div>
                              {recentEvent && (
                                <div className="flex items-center gap-2 text-xs text-destructive">
                                  <AlertTriangle className="h-3 w-3 text-destructive" />
                                  <span>
                                    {recentEvent.type} ·{' '}
                                    {new Date(recentEvent.occurredAt).toLocaleTimeString()}
                                  </span>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => showEventDetails(recentEvent)}
                                  >
                                    View log
                                  </Button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <Dialog open={isAssignDialogOpen} onOpenChange={(open) => (!open ? closeAssignDialog() : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage desk assignments</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium">Desk</p>
              <p className="text-sm text-muted-foreground">{selectedDesk?.deskId ?? '—'}</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Current assignees</p>
              {selectedAssignments.length === 0 && (
                <p className="text-sm text-muted-foreground">No users assigned.</p>
              )}
              {selectedAssignments.map((assignment) => (
                <div
                  key={assignment.id}
                  className="flex items-center justify-between rounded border border-border px-3 py-2 text-sm"
                >
                  <div>
                    <div className="font-medium">{assignment.name}</div>
                    <div className="text-xs text-muted-foreground">{assignment.email}</div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={unassignDeskMutation.isPending}
                    onClick={() =>
                      assignModalDeskId &&
                      unassignDeskMutation.mutate({ deskId: assignModalDeskId, userId: assignment.id })
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <Label htmlFor="assign-user-search">Add user</Label>
              <Input
                id="assign-user-search"
                placeholder="Search by name or email"
                value={assignUserInput}
                onChange={(event) => setAssignUserInput(event.target.value)}
              />
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {filteredMembers.length === 0 && (
                  <p className="text-sm text-muted-foreground">No matching members.</p>
                )}
                {filteredMembers.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between rounded border border-dashed border-border px-3 py-2 text-sm"
                  >
                    <div>
                      <div className="font-medium">{member.name}</div>
                      <div className="text-xs text-muted-foreground">{member.email}</div>
                    </div>
                    <Button
                      size="sm"
                      disabled={assignDeskMutation.isPending}
                      onClick={() =>
                        assignModalDeskId &&
                        assignDeskMutation.mutate({ deskId: assignModalDeskId, userId: member.id })
                      }
                    >
                      Assign
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeAssignDialog}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
