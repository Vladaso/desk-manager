import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { AlertTriangle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { CommandHierarchyDialog } from './command-hierarchy-dialog'
import type {
  DeskTwinResponse,
  DeskPreset,
  DeskPresetSchedule,
  DeskEventSummary,
  MIN_HEIGHT_DEFAULT,
  MAX_HEIGHT_DEFAULT,
  ACTIVE_COMMAND_WINDOW_MS,
  EVENT_VALIDITY_MS,
} from '@desk-manager/shared'

type DeskRowProps = {
  desk: DeskTwinResponse
  commandDraft: string
  onCommandDraftChange: (deskId: string, value: string) => void
  lockCommand: boolean
  onLockCommandChange: (deskId: string, value: boolean) => void
  presets: DeskPreset[]
  schedules: DeskPresetSchedule[]
  isAdmin: boolean
  isEmployee: boolean
  canSync: boolean
  minHeightDefault: typeof MIN_HEIGHT_DEFAULT
  maxHeightDefault: typeof MAX_HEIGHT_DEFAULT
  activeCommandWindowMs: typeof ACTIVE_COMMAND_WINDOW_MS
  eventValidityMs: typeof EVENT_VALIDITY_MS
  onMoveDesk: (params: { deskId: string; positionMm: number; holdSeconds?: number }) => void
  onCreatePreset: (params: {
    deskId: string
    name: string
    heightMm: number
    isDefault: boolean
  }) => void
  onDeleteSchedule: (params: { deskId: string; scheduleId: string }) => void
  onOpenAssignModal: (deskId: string) => void
  onOpenScheduleDialog: (deskId: string, presets: DeskPreset[]) => void
  onOpenPlayback: (deskId: string) => void
  isMoving: boolean
  isDeletingSchedule: boolean
}

export function DeskRow({
  desk,
  commandDraft,
  onCommandDraftChange,
  lockCommand,
  onLockCommandChange,
  presets,
  schedules,
  isAdmin,
  isEmployee,
  canSync,
  minHeightDefault,
  maxHeightDefault,
  activeCommandWindowMs,
  eventValidityMs,
  onMoveDesk,
  onCreatePreset,
  onDeleteSchedule,
  onOpenAssignModal,
  onOpenScheduleDialog,
  onOpenPlayback,
  isMoving,
}: DeskRowProps) {
  const [hierarchyOpen, setHierarchyOpen] = useState(false)
  const { reported, desired } = desk
  const metadata = desk.metadata
  const minHeight = metadata?.minHeightMm ?? minHeightDefault
  const maxHeight = metadata?.maxHeightMm ?? maxHeightDefault
  const progressValue = Math.max(
    0,
    Math.min(1, (reported.positionMm - minHeight) / Math.max(1, maxHeight - minHeight))
  )
  const lastError = reported.lastErrors?.[0]?.errorCode
  const desiredText = desired?.positionMm
    ? `${desired.positionMm} mm (${desired.source})`
    : '\u2014'
  const assignments = desk.assignedTo ?? []
  const lastCmd = desk.latestCommand
  const cmdTime = lastCmd?.updatedAt ?? lastCmd?.createdAt
  const isRecent = cmdTime && Date.now() - new Date(cmdTime).getTime() < activeCommandWindowMs
  const isActiveCommand = lastCmd?.status === 'running' && Boolean(isRecent)
  const isStaleRunning = lastCmd?.status === 'running' && !isActiveCommand
  const displayedStatus = !lastCmd ? 'idle' : isStaleRunning ? 'idle' : (lastCmd.status ?? 'idle')
  const statusTimestamp = cmdTime ? new Date(cmdTime).toLocaleTimeString() : null
  const reportedFlags = reported.flags ?? {}
  const movingUp =
    typeof desired?.positionMm === 'number' && desired.positionMm > reported.positionMm
  const movingDown =
    typeof desired?.positionMm === 'number' && desired.positionMm < reported.positionMm
  const blockedReason = (() => {
    if (reportedFlags.isPositionLost) return 'Position lost'
    if (reportedFlags.isAntiCollision) return 'Anti-collision'
    if (reportedFlags.isOverloadProtectionUp && movingUp) return 'Overload up'
    if (reportedFlags.isOverloadProtectionDown && movingDown) return 'Overload down'
    return null
  })()
  const recentEvent =
    desk.latestEvent &&
    Date.now() - new Date(desk.latestEvent.occurredAt).getTime() <= eventValidityMs
      ? desk.latestEvent
      : undefined

  const handleCommandSubmit = () => {
    const target = Number(commandDraft)
    if (Number.isNaN(target)) {
      toast.error('Please enter a numeric height')
      return
    }
    if (target < minHeight || target > maxHeight) {
      toast.error(`Value must be between ${minHeight} and ${maxHeight} mm`)
      return
    }

    const lockEnabled = lockCommand ?? true

    onMoveDesk({
      deskId: desk.deskId,
      positionMm: target,
      holdSeconds: lockEnabled ? 600 : undefined,
    })
    onCommandDraftChange(desk.deskId, '')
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

  const handleSavePreset = () => {
    const presetName = window.prompt('Preset name', `Preset ${Math.round(reported.positionMm)}`)
    if (!presetName) return
    const draftValue = commandDraft
    const parsedDraft = draftValue ? Number(draftValue) : Number.NaN
    const defaultHeight =
      draftValue && !Number.isNaN(parsedDraft) ? parsedDraft : Math.round(reported.positionMm)
    const heightInput = window.prompt('Preset height (mm)', `${defaultHeight}`)
    if (!heightInput) {
      toast.error('Preset height is required')
      return
    }
    const parsedHeight = Number(heightInput)
    if (Number.isNaN(parsedHeight) || parsedHeight < minHeight || parsedHeight > maxHeight) {
      toast.error(`Height must be a number between ${minHeight} and ${maxHeight} mm`)
      return
    }
    onCreatePreset({
      deskId: desk.deskId,
      name: presetName,
      heightMm: parsedHeight,
      isDefault: false,
    })
  }

  return (
    <>
      <tr
        key={desk.deskId}
        className={cn(
          'border-t border-border/50 transition-colors',
          isActiveCommand && 'border-amber-400 bg-amber-50/40'
        )}
      >
        <td className="py-3 pr-4">
          <div className="font-medium">{desk.deskId}</div>
          <p className="text-xs text-muted-foreground">
            Activations: {reported.usage?.activationsCounter ?? 0}
          </p>
        </td>
        <td className="py-3 pr-4">{reported.positionMm}</td>
        <td className="py-3 pr-4">
          <Badge variant="outline">{reported.status}</Badge>
          {blockedReason && (
            <div className="mt-1 text-[10px] text-amber-600">Blocked: {blockedReason}</div>
          )}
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
          {desk.updatedAt ? new Date(desk.updatedAt).toLocaleString() : '\u2014'}
        </td>
        {isAdmin && (
          <td className="py-3 pr-4">
            <div className="flex items-center gap-2">
              <Avatar className="h-8 w-8">
                <AvatarFallback>{assignments[0]?.name?.[0]?.toUpperCase() ?? '?'}</AvatarFallback>
              </Avatar>
              <div>
                <div className="text-sm font-medium">{assignments[0]?.name ?? 'Unassigned'}</div>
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
                onClick={() => onOpenAssignModal(desk.deskId)}
                data-testid="manage-desk-assignments-button"
              >
                Assign
              </Button>
            </div>
          </td>
        )}
        <td className="py-3">
          <div className="flex flex-col gap-2">
            {(isAdmin || isEmployee) && (
              <div className="rounded border border-dashed border-border p-2 text-xs space-y-1">
                <div className="flex items-center justify-between font-medium">
                  <span>Schedules</span>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => onOpenScheduleDialog(desk.deskId, presets)}
                  >
                    Add
                  </Button>
                </div>
                {schedules.length === 0 && <p className="text-muted-foreground">No schedules</p>}
                {schedules.map((schedule) => (
                  <div
                    key={schedule.id}
                    className="flex items-center justify-between rounded bg-muted px-2 py-1"
                  >
                    <span>
                      {schedule.executeAt
                        ? `${new Date(schedule.executeAt).toLocaleString()} → ${schedule.presetName}`
                        : `${schedule.timeOfDay ?? '--'} → ${schedule.presetName}`}{' '}
                      {typeof schedule.heightMm === 'number' ? `(${schedule.heightMm} mm)` : ''}
                      {schedule.lastExecutedAt && (
                        <span className="ml-1 text-muted-foreground">
                          · last run {new Date(schedule.lastExecutedAt).toLocaleString()}
                        </span>
                      )}
                    </span>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() =>
                        onDeleteSchedule({
                          deskId: desk.deskId,
                          scheduleId: schedule.id,
                        })
                      }
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {(isAdmin || isEmployee) && presets.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {presets.map((preset) => (
                  <Button
                    key={preset.id}
                    size="sm"
                    variant="outline"
                    className="text-xs"
                    onClick={() =>
                      onMoveDesk({
                        deskId: desk.deskId,
                        positionMm: preset.heightMm,
                      })
                    }
                  >
                    {preset.name} ({preset.heightMm} mm)
                  </Button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <input
                type="number"
                min={minHeight}
                max={maxHeight}
                value={commandDraft}
                onChange={(event) => onCommandDraftChange(desk.deskId, event.target.value)}
                className="h-8 w-24 rounded border border-border px-2 text-sm"
                placeholder={`${minHeight}-${maxHeight}`}
              />
              {isAdmin && (
                <label className="flex items-center gap-1 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={lockCommand ?? true}
                    onChange={(event) => onLockCommandChange(desk.deskId, event.target.checked)}
                  />
                  Lock height (10 min)
                </label>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={!canSync || isMoving || !commandDraft.length}
                onClick={handleCommandSubmit}
              >
                Apply
              </Button>
              {(isAdmin || isEmployee) && (
                <Button size="sm" variant="ghost" onClick={handleSavePreset}>
                  Save preset
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => onOpenPlayback(desk.deskId)}>
                Playback
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setHierarchyOpen(true)}>
                Hierarchy
              </Button>
            </div>
            <div className="text-xs text-muted-foreground">
              Latest command: <span className="font-mono text-foreground">{displayedStatus}</span>
              {statusTimestamp && (
                <span className="text-[11px] text-muted-foreground ml-2">
                  {isStaleRunning ? `last run ${statusTimestamp}` : statusTimestamp}
                </span>
              )}
              {lastCmd?.errorCode && (
                <span className="text-[11px] text-muted-foreground ml-2">{lastCmd.errorCode}</span>
              )}
              {lastCmd?.errorMessage && (
                <span className="text-[11px] text-muted-foreground ml-2">
                  {lastCmd.errorMessage}
                </span>
              )}
            </div>
            <div className="text-[10px] uppercase text-muted-foreground">Height</div>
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
                  {recentEvent.type} · {new Date(recentEvent.occurredAt).toLocaleTimeString()}
                </span>
                <Button size="sm" variant="ghost" onClick={() => showEventDetails(recentEvent)}>
                  View log
                </Button>
              </div>
            )}
          </div>
        </td>
      </tr>

      <CommandHierarchyDialog open={hierarchyOpen} onOpenChange={setHierarchyOpen} desk={desk} />
    </>
  )
}
