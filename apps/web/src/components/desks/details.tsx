import { useEffect, useState, useMemo, useCallback } from 'react'
import { Card, CardContent } from '../ui/card'
import { useDesks } from '@/providers/desks-provider'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { client } from '@/lib/api/client'
import { authClient } from '@/lib/auth/client'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { ArrowUpDown, Hash, Signal, Clock, ChevronUp, ChevronDown, Users } from 'lucide-react'
import { Input } from '../ui/input'
import { Avatar, AvatarFallback } from '../ui/avatar'
import { AssignmentDialog } from '../dialogs/settings/desks/assignment-dialog'
import { toast } from 'sonner'
import { debounce } from 'lodash'
import { MIN_HEIGHT_DEFAULT, MAX_HEIGHT_DEFAULT } from '@desk-manager/shared'
import type { DeskTwinResponse, OrganizationMember } from '@desk-manager/shared'

export default function DeskDetails() {
  const { selectedDeskId } = useDesks()
  const { data: session } = authClient.useSession()
  const queryClient = useQueryClient()

  const role = session?.user.role
  const isAdmin = role === 'admin'
  const organizationId = session?.user.organization?.id ?? null

  const [positionMm, setPositionMm] = useState<number>(0)
  const [moveDirection, setMoveDirection] = useState<'up' | 'down' | null>(null)
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false)

  const { data: selectedDesk, isLoading } = useQuery<DeskTwinResponse>({
    queryKey: ['desks', selectedDeskId],
    queryFn: async () => {
      const response = await client.api.desks[':deskId'].$get({
        param: { deskId: selectedDeskId ?? '' },
      })
      const result = await response.json()
      return result as DeskTwinResponse
    },
    enabled: !!selectedDeskId,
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
      if (selectedDeskId) {
        queryClient.invalidateQueries({ queryKey: ['desks', selectedDeskId] })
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
      if (selectedDeskId) {
        queryClient.invalidateQueries({ queryKey: ['desks', selectedDeskId] })
        queryClient.invalidateQueries({ queryKey: ['desks', organizationId] })
      }
      toast.success('User removed from desk')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to unassign user')
    },
  })

  const { mutate: moveDesk } = useMutation({
    mutationFn: async (params: { deskId: string; positionMm: number }) => {
      const response = await client.api.desks[':deskId'].move.$post({
        param: { deskId: params.deskId },
        json: { positionMm: params.positionMm },
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to move desk')
      }
      return result
    },
    onSuccess: () => {
      if (selectedDeskId) {
        queryClient.invalidateQueries({ queryKey: ['desks', selectedDeskId] })
      }
    },
  })

  const minHeight = selectedDesk?.metadata?.minHeightMm ?? MIN_HEIGHT_DEFAULT
  const maxHeight = selectedDesk?.metadata?.maxHeightMm ?? MAX_HEIGHT_DEFAULT

  const clampPosition = useCallback(
    (value: number) => Math.max(minHeight, Math.min(maxHeight, value)),
    [minHeight, maxHeight]
  )

  const debouncedMoveDesk = useMemo(
    () =>
      debounce((deskId: string, position: number) => {
        const clampedPosition = clampPosition(position)
        moveDesk({ deskId, positionMm: clampedPosition })
      }, 500),
    [moveDesk, clampPosition]
  )

  useEffect(() => {
    return () => {
      debouncedMoveDesk.cancel()
    }
  }, [debouncedMoveDesk])

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'idle':
        return 'bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20'
      case 'moving':
        return 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'
      case 'error':
        return 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20'
      default:
        return 'bg-gray-500/10 text-gray-700 dark:text-gray-400 border-gray-500/20'
    }
  }

  useEffect(() => {
    if (selectedDesk?.reported.positionMm) {
      setPositionMm(selectedDesk.reported.positionMm)
    }
  }, [selectedDesk?.reported.positionMm])

  useEffect(() => {
    const interval = setInterval(() => {
      if (moveDirection === 'up') {
        setPositionMm((prev) => Math.min(maxHeight, prev + 1))
      } else if (moveDirection === 'down') {
        setPositionMm((prev) => Math.max(minHeight, prev - 1))
      }
    }, 100)

    return () => clearInterval(interval)
  }, [moveDirection, minHeight, maxHeight])

  if (!selectedDeskId || !selectedDesk || isLoading) {
    return null
  }

  const assignments = selectedDesk.assignedTo ?? []

  return (
    <>
      <Card className="py-0 w-72">
        <div className="flex items-center justify-between border-b px-4 py-3 bg-muted/30">
          <p className="text-sm font-semibold">Desk Details</p>
          <Badge
            variant="outline"
            className={
              selectedDesk.reported.online
                ? 'bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20'
                : 'bg-gray-500/10 text-gray-700 dark:text-gray-400 border-gray-500/20'
            }
          >
            <Signal className="w-3 h-3 mr-1" />
            {selectedDesk.reported.online ? 'Online' : 'Offline'}
          </Badge>
        </div>
        <CardContent className="p-4 space-y-4 pt-0">
          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 border">
              <Hash className="w-4 h-4 mt-0.5 text-muted-foreground" />
              <div className="space-y-2">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Desk ID</p>
                  <p className="font-mono text-sm break-all">{selectedDesk.deskId}</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Name</p>
                  <p className="font-mono text-sm break-all">{selectedDesk.name}</p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 border">
              <div
                className={`w-2 h-2 rounded-full ${
                  selectedDesk.reported.status.toLowerCase() === 'normal'
                    ? 'bg-green-500'
                    : selectedDesk.reported.status.toLowerCase() === 'idle'
                      ? 'bg-blue-500'
                      : 'bg-red-500'
                }`}
              />
              <div className="flex-1">
                <p className="text-xs font-medium text-muted-foreground mb-1">Status</p>
                <Badge variant="outline" className={getStatusColor(selectedDesk.reported.status)}>
                  {selectedDesk.reported.status}
                </Badge>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 border">
              <ArrowUpDown className="w-4 h-4 mt-0.5 text-muted-foreground" />
              <div className="flex-1">
                <p className="text-xs font-medium text-muted-foreground mb-1">Current Height</p>
                <div className="flex items-center justify-between">
                  <p className="text-2xl font-semibold tabular-nums">
                    <Input
                      className="w-20"
                      type="number"
                      min={minHeight}
                      max={maxHeight}
                      value={positionMm}
                      onChange={(event) => {
                        const target = Number((event.target as HTMLInputElement).value)
                        if (!Number.isNaN(target)) {
                          setPositionMm(target)
                          if (selectedDeskId) {
                            debouncedMoveDesk(selectedDeskId, target)
                          }
                        }
                      }}
                      onBlur={() => {
                        const clamped = clampPosition(positionMm)
                        if (clamped !== positionMm) {
                          setPositionMm(clamped)
                        }
                      }}
                    />
                    <span className="text-sm font-normal text-muted-foreground ml-1">mm</span>
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 w-8 p-0"
                      onMouseDown={() => setMoveDirection('up')}
                      onMouseUp={() => {
                        setMoveDirection(null)
                        moveDesk({ deskId: selectedDeskId, positionMm: clampPosition(positionMm) })
                      }}
                    >
                      <ChevronUp className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 w-8 p-0"
                      onMouseDown={() => setMoveDirection('down')}
                      onMouseUp={() => {
                        setMoveDirection(null)
                        moveDesk({ deskId: selectedDeskId, positionMm: clampPosition(positionMm) })
                      }}
                    >
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 border">
                <Users className="w-4 h-4 mt-0.5 text-muted-foreground" />
                <div className="flex-1">
                  <p className="text-xs font-medium text-muted-foreground mb-2">Assigned To</p>
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="text-xs">
                        {assignments[0]?.name?.[0]?.toUpperCase() ?? '?'}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">
                        {assignments[0]?.name ?? 'Unassigned'}
                      </div>
                      {assignments.length > 1 && (
                        <div className="text-xs text-muted-foreground">
                          +{assignments.length - 1} more
                        </div>
                      )}
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setIsAssignDialogOpen(true)}>
                      Manage
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {selectedDesk.updatedAt && (
            <div className="flex items-center gap-2 pt-3 border-t text-xs text-muted-foreground">
              <Clock className="w-3 h-3" />
              <span>Last updated: {new Date(selectedDesk.updatedAt).toLocaleString()}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {isAdmin && (
        <AssignmentDialog
          isOpen={isAssignDialogOpen}
          onClose={() => setIsAssignDialogOpen(false)}
          desk={selectedDesk}
          members={membersQuery.data ?? []}
          onAssign={(params) => assignDeskMutation.mutate(params)}
          onUnassign={(params) => unassignDeskMutation.mutate(params)}
          isAssigning={assignDeskMutation.isPending}
          isUnassigning={unassignDeskMutation.isPending}
        />
      )}
    </>
  )
}
