import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MIN_HEIGHT_DEFAULT, MAX_HEIGHT_DEFAULT } from '@desk-manager/shared'

type CleaningControlsProps = {
  onBulkMove: (positionMm: number) => void
  onBulkSchedule?: (params: { heightMm: number; timeOfDay?: string; executeAt?: string }) => void
  isPending: boolean
  isScheduling?: boolean
}

export function CleaningControls({
  onBulkMove,
  onBulkSchedule,
  isPending,
  isScheduling,
}: CleaningControlsProps) {
  const [scheduleTime, setScheduleTime] = useState('09:00')
  const [scheduleDateTime, setScheduleDateTime] = useState('')
  const [scheduleHeight, setScheduleHeight] = useState(String(MIN_HEIGHT_DEFAULT))

  const handleSchedule = () => {
    if (!onBulkSchedule) return
    const height = Number(scheduleHeight)
    if (Number.isNaN(height)) {
      window.alert('Invalid height value. Please enter a valid number.')
      return
    }
    onBulkSchedule({
      heightMm: height,
      timeOfDay: scheduleDateTime ? undefined : scheduleTime,
      executeAt: scheduleDateTime || undefined,
    })
  }

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-sm">Cleaning controls</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2 items-center">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onBulkMove(MIN_HEIGHT_DEFAULT)}
            disabled={isPending}
          >
            All to low ({MIN_HEIGHT_DEFAULT} mm)
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onBulkMove(MAX_HEIGHT_DEFAULT)}
            disabled={isPending}
          >
            All to high ({MAX_HEIGHT_DEFAULT} mm)
          </Button>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={MIN_HEIGHT_DEFAULT}
              max={MAX_HEIGHT_DEFAULT}
              placeholder="Custom mm"
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  const target = Number((event.target as HTMLInputElement).value)
                  if (!Number.isNaN(target)) {
                    onBulkMove(target)
                  }
                }
              }}
            />
            <span className="text-xs text-muted-foreground">Press Enter to apply to all desks</span>
          </div>
        </div>

        {onBulkSchedule && (
          <div className="flex flex-wrap items-end gap-3 border-t pt-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Global schedule</p>
              <Input
                type="time"
                value={scheduleTime}
                onChange={(event) => setScheduleTime(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">One-time date & time</p>
              <Input
                type="datetime-local"
                value={scheduleDateTime}
                onChange={(event) => setScheduleDateTime(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Height (mm)</p>
              <Input
                type="number"
                min={MIN_HEIGHT_DEFAULT}
                max={MAX_HEIGHT_DEFAULT}
                value={scheduleHeight}
                onChange={(event) => setScheduleHeight(event.target.value)}
              />
            </div>
            <Button size="sm" variant="outline" onClick={handleSchedule} disabled={isScheduling}>
              Schedule all
            </Button>
            <span className="text-xs text-muted-foreground">
              Provide either a daily time or a one-time date/time.
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
