import { useMemo, useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import type { DeskTwinResponse } from '@desk-manager/shared'

type CommandHierarchyDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  desk: DeskTwinResponse
}

const PRIORITY_BY_SOURCE: Record<string, number> = {
  admin: 100,
  cleaning: 90,
  employee: 70,
  schedule: 50,
  system: 30,
}

const ERROR_LABELS: Record<string, string> = {
  superseded: 'Superseded by higher or equal priority',
  higher_priority_active: 'Blocked by higher priority command',
  overridden_by_local: 'Hold expired (local override)',
  collision: 'Collision reported',
  timeout: 'Timed out before reaching target',
  desk_unreachable: 'Desk not reachable',
  gateway_unreachable: 'Gateway unreachable',
  gateway_error: 'Gateway error',
}

export function CommandHierarchyDialog({ open, onOpenChange, desk }: CommandHierarchyDialogProps) {
  const desired = desk.desired
  const latest = desk.latestCommand
  const latestEvent = desk.latestEvent

  const [nowMs, setNowMs] = useState(Date.now())

  useEffect(() => {
    if (!open) return
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [open])

  const holdUntil = desired?.holdUntil ? new Date(desired.holdUntil) : null
  const holdRemainingSeconds =
    holdUntil && !Number.isNaN(holdUntil.getTime())
      ? Math.max(0, Math.round((holdUntil.getTime() - nowMs) / 1000))
      : null
  const reportedFlags = desk.reported.flags ?? {}

  const activeSource = desired?.source ?? null
  const activePriority = typeof desired?.priority === 'number' ? desired.priority : null
  const movingUp =
    typeof desired?.positionMm === 'number' && desired.positionMm > desk.reported.positionMm
  const movingDown =
    typeof desired?.positionMm === 'number' && desired.positionMm < desk.reported.positionMm
  const blockedReason = (() => {
    if (reportedFlags.isPositionLost) return 'Position lost'
    if (reportedFlags.isAntiCollision) return 'Anti-collision engaged'
    if (reportedFlags.isOverloadProtectionUp && movingUp) return 'Overload protection (up)'
    if (reportedFlags.isOverloadProtectionDown && movingDown) return 'Overload protection (down)'
    return null
  })()

  const ladder = useMemo(() => {
    const entries = Object.entries(PRIORITY_BY_SOURCE).sort((a, b) => b[1] - a[1])
    return entries.map(([source, priority]) => ({ source, priority }))
  }, [])

  const decisionSummary = useMemo(() => {
    if (!desired?.commandId || typeof desired.positionMm !== 'number') {
      return 'Idle: no active target. Reported height is the source of truth.'
    }
    if (!desk.reported.online) {
      return 'Offline: target is queued but device is not reporting.'
    }
    if (desk.reported.status === 'Collision') {
      return 'Blocked by collision until cleared.'
    }
    if (blockedReason) {
      return `Blocked: ${blockedReason}.`
    }
    if (holdRemainingSeconds && holdRemainingSeconds > 0) {
      return `Locked by ${activeSource ?? 'command'} for ${holdRemainingSeconds}s.`
    }
    return `Active target from ${activeSource ?? 'unknown'} (no lock).`
  }, [
    activeSource,
    desired?.commandId,
    desired?.positionMm,
    desk.reported.online,
    desk.reported.status,
    blockedReason,
    holdRemainingSeconds,
  ])

  const lastErrorLabel = latest?.errorCode
    ? (ERROR_LABELS[latest.errorCode] ?? latest.errorCode)
    : null
  const constraints = [
    reportedFlags.isAntiCollision ? 'Anti-collision engaged' : null,
    reportedFlags.isOverloadProtectionUp ? 'Overload protection up' : null,
    reportedFlags.isOverloadProtectionDown ? 'Overload protection down' : null,
    reportedFlags.isPositionLost ? 'Position lost' : null,
  ].filter(Boolean) as string[]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Command control hierarchy</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="rounded border bg-muted/30 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-xs">{desk.deskId}</div>
              <Badge
                variant="outline"
                className={desk.reported.online ? '' : 'text-muted-foreground'}
              >
                {desk.reported.online ? 'Online' : 'Offline'}
              </Badge>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              <div>
                <div className="font-medium text-foreground">Reported</div>
                <div>{desk.reported.positionMm} mm</div>
                <div>Status: {desk.reported.status}</div>
                {typeof desk.reported.speedMms === 'number' && (
                  <div>Speed: {Math.round(desk.reported.speedMms)} mm/s</div>
                )}
              </div>
              <div>
                <div className="font-medium text-foreground">Target</div>
                <div>
                  {typeof desired?.positionMm === 'number' ? `${desired.positionMm} mm` : '--'}
                </div>
                <div>Source: {activeSource ?? '--'}</div>
                <div>
                  Priority:{' '}
                  {activePriority ??
                    (activeSource ? (PRIORITY_BY_SOURCE[activeSource] ?? '--') : '--')}
                </div>
                <div>Hold: {holdRemainingSeconds !== null ? `${holdRemainingSeconds}s` : '--'}</div>
              </div>
            </div>
            {desired?.commandId && (
              <div className="mt-2 font-mono text-[11px] text-muted-foreground">
                Command ID: {desired.commandId}
              </div>
            )}
            {blockedReason && (
              <div className="mt-2 text-[11px] text-amber-600">Blocked: {blockedReason}</div>
            )}
            <div className="mt-3 text-xs text-muted-foreground">{decisionSummary}</div>
            <div className="mt-1 text-[11px] text-muted-foreground">
              Updated: {new Date(nowMs).toLocaleTimeString()}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">
              Priority ladder (backend defaults)
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {ladder.map((entry) => {
                const isActive = activeSource === entry.source
                const verdict = activePriority
                  ? entry.priority > activePriority
                    ? 'would supersede'
                    : entry.priority < activePriority
                      ? 'blocked'
                      : 'would supersede'
                  : 'available'
                return (
                  <div
                    key={entry.source}
                    className={`rounded border px-2 py-1 ${isActive ? 'bg-primary/5 border-primary/20' : 'bg-background'}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={isActive ? 'font-medium' : ''}>{entry.source}</span>
                      <span className="font-mono text-muted-foreground">{entry.priority}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {isActive ? 'active' : verdict}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="rounded border bg-muted/30 p-3 text-xs text-muted-foreground space-y-1">
            <div className="font-medium text-foreground">Constraints</div>
            {constraints.length === 0 ? (
              <div>No active safety constraints.</div>
            ) : (
              constraints.map((item) => <div key={item}>{item}</div>)
            )}
          </div>

          <div className="rounded border bg-muted/30 p-3 text-xs text-muted-foreground space-y-1">
            <div className="font-medium text-foreground">Recent signals</div>
            <div>Latest command: {latest?.status ?? 'idle'}</div>
            {(latest?.updatedAt ?? latest?.createdAt) && (
              <div>
                Updated:{' '}
                {new Date((latest.updatedAt ?? latest.createdAt) as string).toLocaleTimeString()}
              </div>
            )}
            {lastErrorLabel && <div>Last arbitration: {lastErrorLabel}</div>}
            {latestEvent && (
              <div>
                Latest event: {latestEvent.type} (
                {new Date(latestEvent.occurredAt).toLocaleTimeString()})
              </div>
            )}
          </div>

          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">How arbitration works</div>
            <ol className="list-decimal pl-4 text-xs text-muted-foreground space-y-1">
              <li>Each command has a numeric priority; higher priority wins.</li>
              <li>An active higher-priority command rejects lower-priority requests.</li>
              <li>A new higher or equal priority command can supersede the active one.</li>
              <li>A hold window (lock) prevents quick local overrides and triggers reasserts.</li>
              <li>Offline or collision states can prevent reaching the target.</li>
            </ol>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
