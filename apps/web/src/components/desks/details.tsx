import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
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
import { throttle } from 'lodash'
import { MIN_HEIGHT_DEFAULT, MAX_HEIGHT_DEFAULT } from '@desk-manager/shared'
import type { DeskTwinResponse, OrganizationMember } from '@desk-manager/shared'

export default function DeskDetails() {
  const { selectedDeskId, playback } = useDesks()
  const { data: session } = authClient.useSession()
  const queryClient = useQueryClient()

  const role = session?.user.role
  const isAdmin = role === 'admin'
  const organizationId = session?.user.organization?.id ?? null

  const [positionMm, setPositionMm] = useState<number>(0)
  const [moveDirection, setMoveDirection] = useState<'up' | 'down' | null>(null)
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false)
  const [manualOverrideUntil, setManualOverrideUntil] = useState(0)
  const [manualHoldSeconds, setManualHoldSeconds] = useState(60)
  const jogKeyRef = useRef<string | null>(null)
  const positionRef = useRef(0)
  const lastSentRef = useRef<{ deskId: string; position: number } | null>(null)
  const [positionDraft, setPositionDraft] = useState('')
  const [isEditingPosition, setIsEditingPosition] = useState(false)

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
    mutationFn: async (params: {
      deskId: string
      positionMm: number
      holdSeconds?: number
      idempotencyKey?: string
    }) => {
      const response = await client.api.desks[':deskId'].move.$post({
        param: { deskId: params.deskId },
        json: {
          positionMm: params.positionMm,
          holdSeconds: params.holdSeconds,
          idempotencyKey: params.idempotencyKey,
        },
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
  const nominalSpeed = selectedDesk?.metadata?.nominalSpeedMms ?? 32
  const stepMm = Math.max(1, Math.round(nominalSpeed / 16))
  const effectiveHoldSeconds = isAdmin && manualHoldSeconds > 0 ? manualHoldSeconds : undefined
  const jogHoldSeconds = effectiveHoldSeconds

  const playbackActive =
    playback.active && playback.deskId === selectedDeskId && typeof playback.heightMm === 'number'
  const reportedHeight = playbackActive
    ? Math.round(playback.heightMm ?? 0)
    : (selectedDesk?.reported.positionMm ?? 0)
  const reportedSpeed = selectedDesk?.reported.speedMms ?? 0
  const reportedAt = selectedDesk?.reported.capturedAt ?? selectedDesk?.updatedAt
  const targetHeight = playbackActive
    ? Math.round(playback.heightMm ?? 0)
    : selectedDesk?.desired?.positionMm
  const targetSource = playbackActive ? 'Playback' : selectedDesk?.desired?.source
  const targetHoldUntil = playbackActive ? undefined : selectedDesk?.desired?.holdUntil
  const latestCommand = selectedDesk?.latestCommand
  const commandStatus = latestCommand?.status ?? 'idle'
  const commandUpdatedAt = latestCommand?.updatedAt ?? latestCommand?.createdAt
  const activePriority = selectedDesk?.desired?.priority
  const activeCommandId = selectedDesk?.desired?.commandId
  const lastErrorCode = latestCommand?.errorCode
  const lastErrorMessage = latestCommand?.errorMessage
  const deltaMm =
    typeof targetHeight === 'number' ? Math.round(targetHeight - reportedHeight) : null
  const holdUntilDate =
    targetHoldUntil && !Number.isNaN(new Date(targetHoldUntil as string).getTime())
      ? new Date(targetHoldUntil as string)
      : null
  const holdUntilLabel = holdUntilDate ? holdUntilDate.toLocaleTimeString() : null
  const holdRemainingSeconds = holdUntilDate
    ? Math.max(0, Math.round((holdUntilDate.getTime() - Date.now()) / 1000))
    : null
  const holdActive = Boolean(holdRemainingSeconds && holdRemainingSeconds > 0)
  const commandStatusLabel = playbackActive ? 'playback' : holdActive ? 'holding' : commandStatus
  const reportedAgeSeconds =
    playbackActive || !reportedAt || Number.isNaN(new Date(reportedAt as string).getTime())
      ? null
      : Math.max(0, Math.round((Date.now() - new Date(reportedAt as string).getTime()) / 1000))

  const reportedFlags = playbackActive ? {} : (selectedDesk?.reported.flags ?? {})
  const blockedReason = (() => {
    if (reportedFlags.isPositionLost) return 'Position lost'
    if (reportedFlags.isAntiCollision) return 'Anti-collision engaged'
    const movingUp = typeof targetHeight === 'number' && targetHeight > reportedHeight
    const movingDown = typeof targetHeight === 'number' && targetHeight < reportedHeight
    if (reportedFlags.isOverloadProtectionUp && movingUp) return 'Overload protection (up)'
    if (reportedFlags.isOverloadProtectionDown && movingDown) return 'Overload protection (down)'
    return null
  })()

  const clampPosition = useCallback(
    (value: number) => Math.max(minHeight, Math.min(maxHeight, value)),
    [minHeight, maxHeight]
  )

  useEffect(() => {
    jogKeyRef.current = null
    lastSentRef.current = null
  }, [selectedDeskId])

  useEffect(() => {
    if (!isAdmin && manualHoldSeconds !== 0) {
      setManualHoldSeconds(0)
    }
  }, [isAdmin, manualHoldSeconds])

  const scheduleManualOverride = useCallback((durationMs: number) => {
    const until = Date.now() + durationMs
    setManualOverrideUntil((prev) => Math.max(prev, until))
  }, [])

  useEffect(() => {
    if (!manualOverrideUntil) return
    const remaining = manualOverrideUntil - Date.now()
    if (remaining <= 0) {
      setManualOverrideUntil(0)
      return
    }
    const timer = window.setTimeout(() => setManualOverrideUntil(0), remaining)
    return () => window.clearTimeout(timer)
  }, [manualOverrideUntil])

  const sendMove = useCallback(
    (deskId: string, position: number, holdSeconds?: number, idempotencyKey?: string) => {
      const rounded = Math.round(position)
      const lastSent = lastSentRef.current
      if (lastSent && lastSent.deskId === deskId && Math.abs(lastSent.position - rounded) < 1) {
        return
      }
      lastSentRef.current = { deskId, position: rounded }
      scheduleManualOverride(1500)
      moveDesk({ deskId, positionMm: rounded, holdSeconds, idempotencyKey })
    },
    [moveDesk, scheduleManualOverride]
  )

  const ensureJogKey = useCallback(() => {
    if (!selectedDeskId) {
      return null
    }
    if (!jogKeyRef.current) {
      const random =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : Math.random().toString(36).slice(2)
      jogKeyRef.current = `jog:${selectedDeskId}:${random}`
    }
    return jogKeyRef.current
  }, [selectedDeskId])

  const throttledMoveDesk = useMemo(
    () =>
      throttle(
        (deskId: string, position: number, holdSeconds?: number, idempotencyKey?: string) => {
          const clampedPosition = clampPosition(position)
          sendMove(deskId, clampedPosition, holdSeconds, idempotencyKey)
        },
        500,
        { leading: true, trailing: true }
      ),
    [sendMove, clampPosition]
  )

  useEffect(() => {
    return () => {
      throttledMoveDesk.cancel()
    }
  }, [throttledMoveDesk])

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'normal':
        return 'bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20'
      case 'collision':
        return 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20'
      case 'poweroff':
        return 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border-slate-500/20'
      default:
        return 'bg-gray-500/10 text-gray-700 dark:text-gray-400 border-gray-500/20'
    }
  }

  const playbackHeight =
    playback.active && playback.deskId === selectedDeskId ? playback.heightMm : undefined
  const positionInputValue = playbackActive ? String(Math.round(reportedHeight)) : positionDraft

  useEffect(() => {
    if (typeof playbackHeight === 'number') {
      setPositionMm(Math.round(playbackHeight))
      return
    }
    if (moveDirection || manualOverrideUntil > Date.now()) {
      return
    }
    if (holdActive && typeof targetHeight === 'number') {
      setPositionMm(targetHeight)
      return
    }
    if (selectedDesk?.reported.positionMm) {
      setPositionMm(selectedDesk.reported.positionMm)
    }
  }, [
    playbackHeight,
    selectedDesk?.reported.positionMm,
    targetHeight,
    holdActive,
    moveDirection,
    manualOverrideUntil,
  ])

  useEffect(() => {
    positionRef.current = positionMm
  }, [positionMm])

  useEffect(() => {
    if (isEditingPosition) return
    if (typeof positionMm === 'number') {
      setPositionDraft(String(Math.round(positionMm)))
    }
  }, [positionMm, isEditingPosition])

  const commitDraftPosition = useCallback(() => {
    if (!selectedDeskId) {
      setPositionDraft(String(positionMm))
      return
    }
    const parsed = Number(positionDraft)
    if (Number.isNaN(parsed)) {
      setPositionDraft(String(positionMm))
      return
    }
    const clamped = clampPosition(parsed)
    setPositionMm(clamped)
    sendMove(selectedDeskId, clamped, effectiveHoldSeconds)
  }, [clampPosition, effectiveHoldSeconds, positionDraft, positionMm, selectedDeskId, sendMove])

  useEffect(() => {
    if (!moveDirection || !selectedDeskId) {
      return
    }

    const interval = setInterval(() => {
      setPositionMm((prev) => {
        const next =
          moveDirection === 'up'
            ? Math.min(maxHeight, prev + stepMm)
            : Math.max(minHeight, prev - stepMm)
        const jogKey = ensureJogKey()
        throttledMoveDesk(selectedDeskId, next, jogHoldSeconds, jogKey ?? undefined)
        return next
      })
    }, 150)

    return () => clearInterval(interval)
  }, [
    moveDirection,
    minHeight,
    maxHeight,
    selectedDeskId,
    throttledMoveDesk,
    stepMm,
    jogHoldSeconds,
    ensureJogKey,
  ])

  const startMove = useCallback(
    (direction: 'up' | 'down') => {
      if (!selectedDeskId) return
      const jogKey = ensureJogKey()
      setMoveDirection(direction)
      setPositionMm((prev) => {
        const next =
          direction === 'up'
            ? Math.min(maxHeight, prev + stepMm)
            : Math.max(minHeight, prev - stepMm)
        throttledMoveDesk(selectedDeskId, next, jogHoldSeconds, jogKey ?? undefined)
        return next
      })
    },
    [ensureJogKey, maxHeight, minHeight, selectedDeskId, stepMm, throttledMoveDesk, jogHoldSeconds]
  )

  const stopMove = useCallback(() => {
    if (!selectedDeskId) {
      setMoveDirection(null)
      throttledMoveDesk.flush()
      scheduleManualOverride(1500)
      jogKeyRef.current = null
      return
    }
    const jogKey = ensureJogKey()
    const finalPosition = clampPosition(positionRef.current)
    setMoveDirection(null)
    throttledMoveDesk.flush()
    sendMove(selectedDeskId, finalPosition, jogHoldSeconds, jogKey ?? undefined)
    scheduleManualOverride(1500)
    jogKeyRef.current = null
  }, [
    clampPosition,
    ensureJogKey,
    jogHoldSeconds,
    scheduleManualOverride,
    sendMove,
    selectedDeskId,
    throttledMoveDesk,
  ])

  if (!selectedDeskId || !selectedDesk || isLoading) {
    return null
  }

  const assignments = selectedDesk.assignedTo ?? []

  return (
    <>
      <Card className="py-0 w-64 sm:w-72 max-h-[75vh] overflow-y-auto no-scrollbar">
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
        <CardContent className="p-3 sm:p-4 space-y-4 pt-0">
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
                    : selectedDesk.reported.status.toLowerCase() === 'collision'
                      ? 'bg-red-500'
                      : selectedDesk.reported.status.toLowerCase() === 'poweroff'
                        ? 'bg-slate-400'
                        : 'bg-gray-400'
                }`}
              />
              <div className="flex-1">
                <p className="text-xs font-medium text-muted-foreground mb-1">Status</p>
                <Badge variant="outline" className={getStatusColor(selectedDesk.reported.status)}>
                  {selectedDesk.reported.status}
                </Badge>
                {blockedReason && (
                  <div className="mt-1 text-[11px] text-amber-600">{blockedReason}</div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Heights</p>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border bg-muted/50 p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Reported</p>
                  <p className="text-lg font-semibold tabular-nums">{reportedHeight} mm</p>
                  <p className="text-[10px] text-muted-foreground">Physical desk state</p>
                </div>
                <div className="rounded-lg border bg-muted/50 p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Target</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {typeof targetHeight === 'number' ? `${targetHeight} mm` : '--'}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {targetSource ? `Source: ${targetSource}` : 'No active target'}
                    {holdUntilLabel ? ` | Hold until ${holdUntilLabel}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Speed: {Math.round(reportedSpeed)} mm/s</span>
                {reportedAgeSeconds !== null && (
                  <span>{reportedAgeSeconds}s since last report</span>
                )}
              </div>
              {deltaMm !== null && (
                <p className="text-[11px] text-muted-foreground">
                  {deltaMm > 0 ? '+' : ''}
                  {deltaMm} mm from target
                </p>
              )}
            </div>

            <div className="rounded-lg border bg-muted/50 p-3">
              <p className="text-xs font-medium text-muted-foreground mb-2">Control State</p>
              <div className="space-y-1 text-[11px] text-muted-foreground">
                <div>
                  Command:{' '}
                  <span className="font-medium text-foreground capitalize">
                    {commandStatusLabel}
                  </span>
                </div>
                {targetSource && (
                  <div>
                    Source: <span className="text-foreground">{targetSource}</span>
                  </div>
                )}
                {typeof activePriority === 'number' && (
                  <div>
                    Priority: <span className="text-foreground">{activePriority}</span>
                  </div>
                )}
                {holdRemainingSeconds !== null && holdRemainingSeconds > 0 && (
                  <div>
                    Hold: <span className="text-foreground">{holdRemainingSeconds}s</span>
                  </div>
                )}
                {blockedReason && (
                  <div>
                    Blocked: <span className="text-foreground">{blockedReason}</span>
                  </div>
                )}
                {activeCommandId && (
                  <div className="font-mono text-[10px] text-muted-foreground">
                    Command ID: {activeCommandId}
                  </div>
                )}
                {lastErrorCode && (
                  <div className="text-destructive">Last error: {lastErrorCode}</div>
                )}
                {lastErrorMessage && (
                  <div className="text-[10px] text-muted-foreground">{lastErrorMessage}</div>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 border">
              <ArrowUpDown className="w-4 h-4 mt-0.5 text-muted-foreground" />
              <div className="flex-1 space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Set Target Height</p>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Input
                      className="w-20"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={positionInputValue}
                      readOnly={playbackActive}
                      onChange={(event) => {
                        if (playbackActive) return
                        setPositionDraft((event.target as HTMLInputElement).value)
                      }}
                      onFocus={() => setIsEditingPosition(true)}
                      onBlur={() => {
                        setIsEditingPosition(false)
                        commitDraftPosition()
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          setIsEditingPosition(false)
                          commitDraftPosition()
                        }
                      }}
                    />
                    <span className="text-sm font-normal text-muted-foreground">mm</span>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 w-8 p-0"
                      onPointerDown={() => startMove('up')}
                      onPointerUp={stopMove}
                      onPointerLeave={stopMove}
                      onPointerCancel={stopMove}
                    >
                      <ChevronUp className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 w-8 p-0"
                      onPointerDown={() => startMove('down')}
                      onPointerUp={stopMove}
                      onPointerLeave={stopMove}
                      onPointerCancel={stopMove}
                    >
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span>Hold</span>
                    <select
                      className="h-7 rounded border border-input bg-background px-2 text-[11px]"
                      value={manualHoldSeconds}
                      onChange={(event) => {
                        const value = Number(event.target.value)
                        setManualHoldSeconds(Number.isNaN(value) ? 0 : value)
                      }}
                    >
                      <option value={0}>None</option>
                      <option value={15}>15s</option>
                      <option value={30}>30s</option>
                      <option value={60}>60s</option>
                      <option value={120}>120s</option>
                      <option value={300}>300s</option>
                      <option value={600}>600s</option>
                    </select>
                  </div>
                )}
                <div className="text-[11px] text-muted-foreground">
                  Command: <span className="font-medium text-foreground">{commandStatusLabel}</span>
                  {commandUpdatedAt && (
                    <span className="ml-1">{new Date(commandUpdatedAt).toLocaleTimeString()}</span>
                  )}
                  {latestCommand?.errorCode && (
                    <span className="ml-2 text-destructive">{latestCommand.errorCode}</span>
                  )}
                </div>
                {playback.active && playback.deskId === selectedDeskId && playback.timeLabel && (
                  <p className="text-[11px] text-muted-foreground">
                    Playback: {playback.timeLabel}
                  </p>
                )}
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
