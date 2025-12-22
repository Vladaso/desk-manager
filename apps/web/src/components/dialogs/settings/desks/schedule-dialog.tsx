import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import type { DeskPreset } from '@desk-manager/shared'

type ScheduleDialogProps = {
  isOpen: boolean
  onClose: () => void
  deskId: string | null
  presets: DeskPreset[]
  onCreateSchedule: (params: {
    deskId: string
    presetId: string
    timeOfDay?: string
    executeAt?: string
  }) => Promise<unknown>
  isPending: boolean
}

export function ScheduleDialog({
  isOpen,
  onClose,
  deskId,
  presets,
  onCreateSchedule,
  isPending,
}: ScheduleDialogProps) {
  const [scheduleTime, setScheduleTime] = useState('09:00')
  const [scheduleDateTime, setScheduleDateTime] = useState('')
  const [schedulePresetId, setSchedulePresetId] = useState<string>(presets[0]?.id ?? '')

  useEffect(() => {
    if (!isOpen) return
    if (!presets.length) {
      setSchedulePresetId('')
      return
    }
    if (!schedulePresetId || !presets.some((preset) => preset.id === schedulePresetId)) {
      setSchedulePresetId(presets[0]?.id ?? '')
    }
  }, [isOpen, presets, schedulePresetId])

  const handleClose = () => {
    setScheduleTime('09:00')
    setScheduleDateTime('')
    setSchedulePresetId(presets[0]?.id ?? '')
    onClose()
  }

  const handleSave = async () => {
    if (!deskId || !schedulePresetId) {
      toast.error('Select a preset')
      return
    }
    try {
      await onCreateSchedule({
        deskId,
        presetId: schedulePresetId,
        timeOfDay: scheduleDateTime ? undefined : scheduleTime,
        executeAt: scheduleDateTime || undefined,
      })
      handleClose()
    } catch {
      // Error already handled by mutation
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => (!open ? handleClose() : null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Schedule preset</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <p className="text-sm text-muted-foreground">Desk: {deskId ?? '—'}</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="schedule-time">Time (HH:MM)</Label>
            <Input
              id="schedule-time"
              type="time"
              value={scheduleTime}
              onChange={(event) => setScheduleTime(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="schedule-datetime">One-time date & time</Label>
            <Input
              id="schedule-datetime"
              type="datetime-local"
              value={scheduleDateTime}
              onChange={(event) => setScheduleDateTime(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Provide either a daily time or a one-time date/time.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="schedule-preset">Preset</Label>
            <select
              id="schedule-preset"
              className="w-full rounded border border-border bg-background px-2 py-1 text-sm"
              value={schedulePresetId}
              onChange={(event) => setSchedulePresetId(event.target.value)}
            >
              {presets.length === 0 ? (
                <option value="">No presets available</option>
              ) : (
                presets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name} ({preset.heightMm} mm)
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isPending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
