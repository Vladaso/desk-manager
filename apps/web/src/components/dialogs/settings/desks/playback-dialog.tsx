import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { DeskSeriesPoint } from '@desk-manager/shared'

type PlaybackDialogProps = {
  isOpen: boolean
  onClose: () => void
  deskId: string | null
  series?: DeskSeriesPoint[]
  isLoading: boolean
}

export function PlaybackDialog({
  isOpen,
  onClose,
  deskId,
  series,
  isLoading,
}: PlaybackDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => (!open ? onClose() : null)}>
      <DialogContent className="max-h-[480px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Playback preview</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Desk: {deskId ?? '—'}</p>
          {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {series && series.length === 0 && (
            <p className="text-sm text-muted-foreground">No samples available.</p>
          )}
          {series && series.length > 0 && (
            <div className="space-y-1">
              {series.map((point) => {
                const pct = Math.max(0, Math.min(100, ((point.positionMm - 500) / 900) * 100))
                return (
                  <div key={point.occurredAt} className="flex items-center gap-2 text-xs">
                    <div className="w-28 text-muted-foreground">
                      {new Date(point.occurredAt).toLocaleTimeString()}
                    </div>
                    <div className="flex-1 h-2 rounded-full bg-slate-200 relative overflow-hidden">
                      <div
                        className="h-full bg-slate-900"
                        style={{ width: `${pct}%` }}
                        title={`${point.positionMm} mm`}
                      />
                    </div>
                    <span className="w-16 text-right">{point.positionMm} mm</span>
                    {point.isCollision && <span className="text-destructive">Collision</span>}
                  </div>
                )
              })}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
