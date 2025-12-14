import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { authClient } from '@/lib/auth/client'
import { client } from '@/lib/api/client'
import { Button } from '@/components/ui/button'
import { BarChart, RefreshCw, ServerCog } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useState } from 'react'
import { WiFi2BleBoxStatus } from './desks/wifi2ble-box-status'
import { CleaningControls } from './desks/cleaning-controls'
import { DeskInventoryTable } from './desks/desk-inventory-table'
import { AssignmentDialog } from './desks/assignment-dialog'
import { PlaybackDialog } from './desks/playback-dialog'
import { ScheduleDialog } from './desks/schedule-dialog'
import type {
  DeskListResponse,
  DeskStatusResponse,
  OrganizationMember,
  DeskPreset,
  DeskPresetSchedule,
  DeskSeriesPoint,
} from '@desk-manager/shared'
import {
  MIN_HEIGHT_DEFAULT,
  MAX_HEIGHT_DEFAULT,
  ACTIVE_COMMAND_WINDOW_MS,
  EVENT_VALIDITY_MS,
} from '@desk-manager/shared'
import { useRouter } from '@tanstack/react-router'
import { Modals } from '@/lib/hooks/useModals'

export function DesksSection() {
  const { data: session } = authClient.useSession()
  const queryClient = useQueryClient()
  const [commandDrafts, setCommandDrafts] = useState<Record<string, string>>({})
  const [assignModalDeskId, setAssignModalDeskId] = useState<string | null>(null)
  const [playbackDeskId, setPlaybackDeskId] = useState<string | null>(null)
  const [scheduleModalDeskId, setScheduleModalDeskId] = useState<string | null>(null)
  const [lockCommand, setLockCommand] = useState<Record<string, boolean>>({})
  const organizationId = session?.user.organization?.id ?? null
  const role = session?.user.role
  const userId = session?.user.id
  const isAdmin = role === 'admin'
  const isCleaner = role === 'cleaner'
  const isEmployee = !isAdmin && !isCleaner

  const { setOpen: setSettingsDialogOpen } = Modals.useSettingsDialog()
  const router = useRouter()

  const updateCommandDraft = (deskId: string, value: string) => {
    setCommandDrafts((prev) => ({
      ...prev,
      [deskId]: value,
    }))
  }

  const updateLockCommand = (deskId: string, value: boolean) => {
    setLockCommand((prev) => ({
      ...prev,
      [deskId]: value,
    }))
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
      return result as unknown as DeskListResponse
    },
    enabled: !!organizationId,
    refetchInterval: organizationId ? 5000 : false,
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
    enabled: isAdmin && !!organizationId,
  })

  const moveDeskMutation = useMutation({
    mutationFn: async (params: { deskId: string; positionMm: number; holdSeconds?: number }) => {
      const response = await client.api.desks[':deskId'].move.$post({
        param: { deskId: params.deskId },
        json: {
          positionMm: params.positionMm,
          holdSeconds: params.holdSeconds,
        },
      })
      const result = await response.json()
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

  const bulkCleaningMutation = useMutation({
    mutationFn: async (params: { positionMm: number }) => {
      const response = await client.api.desks.cleaning['move-all'].$post({
        json: { positionMm: params.positionMm },
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(
          (result as { message?: string }).message ?? 'Failed to trigger cleaning move'
        )
      }
      return result
    },
    onSuccess: () => {
      if (organizationId) {
        queryClient.invalidateQueries({ queryKey: ['desks', organizationId] })
      }
      toast.success('Cleaning move dispatched')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to trigger cleaning move')
    },
  })

  const resetOrgMutation = useMutation({
    mutationFn: async () => {
      const response = await client.api.desks.debug.reset.$post()
      const result = await response.json()
      if (!response.ok) {
        throw new Error(
          (result as { message?: string }).message ?? 'Failed to reset organization desks'
        )
      }
      return result
    },
    onSuccess: () => {
      if (organizationId) {
        queryClient.invalidateQueries({ queryKey: ['desks', organizationId] })
        queryClient.invalidateQueries({ queryKey: ['deskStatus', organizationId] })
      }
      toast.success('Desk data cleared. Run Sync Now to ingest current devices.')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to reset organization desks')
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
      const response = await client.api.desks[':deskId'].assign.$post({
        param: { deskId: params.deskId },
        json: { userId: params.userId, role: params.role },
      })
      const result = await response.json()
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
      const response = await client.api.desks[':deskId'].unassign.$post({
        param: { deskId: params.deskId },
        json: { userId: params.userId },
      })
      const result = await response.json()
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

  const playbackSeriesQuery = useQuery({
    queryKey: ['series', playbackDeskId],
    queryFn: async () => {
      if (!playbackDeskId) return { series: [] as DeskSeriesPoint[] }
      const response = await client.api.desks[':deskId'].series.$get({
        param: { deskId: playbackDeskId },
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load series')
      }
      return result as { series: DeskSeriesPoint[] }
    },
    enabled: Boolean(playbackDeskId),
  })

  const status = deskStatusQuery.data
  const desks = desksQuery.data?.desks ?? []

  // Role-aware filtering and ordering
  let desksForView = desks
  if (isEmployee && userId) {
    desksForView = desksForView.filter((desk) =>
      (desk.assignedTo ?? []).some((assignment) => assignment.id === userId)
    )
  }
  desksForView = [...desksForView].sort((a, b) => {
    const aActive = Boolean(a.desired?.commandId)
    const bActive = Boolean(b.desired?.commandId)
    if (aActive !== bActive) return aActive ? -1 : 1
    const aAssigned = (a.assignedTo?.length ?? 0) > 0
    const bAssigned = (b.assignedTo?.length ?? 0) > 0
    if (aAssigned !== bAssigned) return aAssigned ? -1 : 1
    return a.deskId.localeCompare(b.deskId)
  })

  const selectedDesk = desksForView.find((desk) => desk.deskId === assignModalDeskId)

  // Prepare preset queries per desk (admin/employee only)
  const presetQueries = useQueries({
    queries: desksForView.map((deskItem) => ({
      queryKey: ['deskPresets', deskItem.deskId],
      queryFn: async () => {
        const response = await client.api.desks[':deskId'].presets.$get({
          param: { deskId: deskItem.deskId },
        })
        const result = await response.json()
        if (!response.ok) {
          throw new Error((result as { message?: string }).message ?? 'Failed to load presets')
        }
        return result as unknown as { presets: DeskPreset[] }
      },
      enabled: (isAdmin || isEmployee) && !!organizationId,
    })),
  })
  const presetMap = new Map<string, DeskPreset[]>()
  presetQueries.forEach((query, index) => {
    const deskId = desksForView[index]?.deskId
    if (deskId) {
      presetMap.set(deskId, (query.data?.presets ?? []) as DeskPreset[])
    }
  })

  const createPresetMutation = useMutation({
    mutationFn: async (params: {
      deskId: string
      name: string
      heightMm: number
      isDefault: boolean
    }) => {
      const response = await client.api.desks[':deskId'].presets.$post({
        param: { deskId: params.deskId },
        json: {
          heightMm: params.heightMm,
        },
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to save preset')
      }
      return result
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['deskPresets', variables.deskId] })
      toast.success('Preset saved')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to save preset')
    },
  })

  const createScheduleMutation = useMutation({
    mutationFn: async (params: {
      deskId: string
      presetId: string
      timeOfDay?: string
      executeAt?: string
    }) => {
      const response = await client.api.desks[':deskId']['preset-schedules'].$post({
        param: { deskId: params.deskId },
        json: {
          presetId: params.presetId,
          timeOfDay: params.timeOfDay,
          executeAt: params.executeAt,
        },
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to create schedule')
      }
      return result
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['deskSchedules', variables.deskId] })
      toast.success('Schedule saved')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to save schedule')
    },
  })

  const deleteScheduleMutation = useMutation({
    mutationFn: async (params: { deskId: string; scheduleId: string }) => {
      const response = await client.api.desks[':deskId']['preset-schedules'][':scheduleId'].$delete(
        {
          param: { deskId: params.deskId, scheduleId: params.scheduleId },
        }
      )
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to delete schedule')
      }
      return result
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['deskSchedules', variables.deskId] })
      toast.success('Schedule removed')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to delete schedule')
    },
  })

  const scheduleQueries = useQueries({
    queries: desksForView.map((deskItem) => ({
      queryKey: ['deskSchedules', deskItem.deskId],
      queryFn: async () => {
        const response = await client.api.desks[':deskId']['preset-schedules'].$get({
          param: { deskId: deskItem.deskId },
        })
        const result = await response.json()
        if (!response.ok) {
          throw new Error((result as { message?: string }).message ?? 'Failed to load schedules')
        }
        return result as unknown as { schedules: DeskPresetSchedule[] }
      },
      enabled: (isAdmin || isEmployee) && !!organizationId,
    })),
  })
  const scheduleMap = new Map<string, DeskPresetSchedule[]>()
  scheduleQueries.forEach((query, index) => {
    const deskId = desksForView[index]?.deskId
    if (deskId) {
      scheduleMap.set(deskId, (query.data?.schedules ?? []) as DeskPresetSchedule[])
    }
  })

  const canSync = Boolean(status?.configured)

  const openScheduleDialog = (deskId: string, presets: DeskPreset[]) => {
    if (!presets.length) {
      toast.error('Create a preset first')
      return
    }
    setScheduleModalDeskId(deskId)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mr-6">
        <h2 className="text-xl font-semibold">Desks</h2>

        <div className="flex flex-col gap-4 items-end">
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
            {isAdmin && (
              <Button
                size="sm"
                variant="destructive"
                disabled={resetOrgMutation.isPending}
                onClick={() => {
                  if (
                    !window.confirm('This will delete all desk data for this workspace. Continue?')
                  ) {
                    return
                  }
                  resetOrgMutation.mutate()
                }}
              >
                Reset desks
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setSettingsDialogOpen(false, 'desks')
                router.navigate({ to: '/analytics' })
              }}
            >
              <BarChart className="h-4 w-4 mr-2" />
              Analytics
            </Button>
          </div>
        </div>
      </div>

      <div className="relative">
        <div className="py-2 px-6 space-y-6">
          <CleaningControls
            onBulkMove={(positionMm) => bulkCleaningMutation.mutate({ positionMm })}
            isPending={bulkCleaningMutation.isPending}
          />

          <WiFi2BleBoxStatus
            status={status}
            hasOrganization={Boolean(session?.user.organization)}
          />

          <DeskInventoryTable
            desks={desksForView}
            canSync={canSync}
            commandDrafts={commandDrafts}
            lockCommands={lockCommand}
            presetMap={presetMap}
            scheduleMap={scheduleMap}
            isAdmin={isAdmin}
            isEmployee={isEmployee}
            organizationId={organizationId}
            minHeightDefault={MIN_HEIGHT_DEFAULT}
            maxHeightDefault={MAX_HEIGHT_DEFAULT}
            activeCommandWindowMs={ACTIVE_COMMAND_WINDOW_MS}
            eventValidityMs={EVENT_VALIDITY_MS}
            onCommandDraftChange={updateCommandDraft}
            onLockCommandChange={updateLockCommand}
            onMoveDesk={(params) => moveDeskMutation.mutate(params)}
            onCreatePreset={(params) => createPresetMutation.mutate(params)}
            onDeleteSchedule={(params) => deleteScheduleMutation.mutate(params)}
            onOpenAssignModal={setAssignModalDeskId}
            onOpenScheduleDialog={openScheduleDialog}
            onOpenPlayback={setPlaybackDeskId}
            isMoving={moveDeskMutation.isPending}
            isDeletingSchedule={deleteScheduleMutation.isPending}
          />
        </div>

        {isAdmin && (
          <AssignmentDialog
            isOpen={Boolean(assignModalDeskId)}
            onClose={() => setAssignModalDeskId(null)}
            desk={selectedDesk}
            members={membersQuery.data ?? []}
            onAssign={(params) => assignDeskMutation.mutate(params)}
            onUnassign={(params) => unassignDeskMutation.mutate(params)}
            isAssigning={assignDeskMutation.isPending}
            isUnassigning={unassignDeskMutation.isPending}
          />
        )}

        <PlaybackDialog
          isOpen={Boolean(playbackDeskId)}
          onClose={() => setPlaybackDeskId(null)}
          deskId={playbackDeskId}
          series={playbackSeriesQuery.data?.series}
          isLoading={playbackSeriesQuery.isLoading}
        />

        <ScheduleDialog
          isOpen={Boolean(scheduleModalDeskId)}
          onClose={() => setScheduleModalDeskId(null)}
          deskId={scheduleModalDeskId}
          presets={presetMap.get(scheduleModalDeskId ?? '') ?? []}
          onCreateSchedule={(params) => createScheduleMutation.mutateAsync(params)}
          isPending={createScheduleMutation.isPending}
        />
      </div>
    </div>
  )
}
