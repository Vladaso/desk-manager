import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DeskRow } from './desk-row'
import type {
  DeskTwinResponse,
  DeskPreset,
  DeskPresetSchedule,
  MIN_HEIGHT_DEFAULT,
  MAX_HEIGHT_DEFAULT,
  ACTIVE_COMMAND_WINDOW_MS,
  EVENT_VALIDITY_MS,
} from '@desk-manager/shared'

type DeskInventoryTableProps = {
  desks: DeskTwinResponse[]
  canSync: boolean
  commandDrafts: Record<string, string>
  lockCommands: Record<string, boolean>
  presetMap: Map<string, DeskPreset[]>
  scheduleMap: Map<string, DeskPresetSchedule[]>
  isAdmin: boolean
  isEmployee: boolean
  organizationId: string | null
  minHeightDefault: typeof MIN_HEIGHT_DEFAULT
  maxHeightDefault: typeof MAX_HEIGHT_DEFAULT
  activeCommandWindowMs: typeof ACTIVE_COMMAND_WINDOW_MS
  eventValidityMs: typeof EVENT_VALIDITY_MS
  onCommandDraftChange: (deskId: string, value: string) => void
  onLockCommandChange: (deskId: string, value: boolean) => void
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

export function DeskInventoryTable({
  desks,
  canSync,
  commandDrafts,
  lockCommands,
  presetMap,
  scheduleMap,
  isAdmin,
  isEmployee,
  minHeightDefault,
  maxHeightDefault,
  activeCommandWindowMs,
  eventValidityMs,
  onCommandDraftChange,
  onLockCommandChange,
  onMoveDesk,
  onCreatePreset,
  onDeleteSchedule,
  onOpenAssignModal,
  onOpenScheduleDialog,
  onOpenPlayback,
  isMoving,
  isDeletingSchedule,
}: DeskInventoryTableProps) {
  if (!canSync && desks.length === 0) {
    return (
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-sm">Desk Inventory</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-muted-foreground">
            Configure a WiFi2BLE URL in Settings to start ingesting desks.
          </div>
        </CardContent>
      </Card>
    )
  }

  if (canSync && desks.length === 0) {
    return (
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-sm">Desk Inventory</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-muted-foreground">
            No desks to show. Trigger a sync, or ensure desks are assigned to you.
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-sm">Desk Inventory</CardTitle>
      </CardHeader>
      <CardContent>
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
                {isAdmin && <th className="py-2 font-medium">Assignment</th>}
                <th className="py-2 font-medium">Command</th>
              </tr>
            </thead>
            <tbody>
              {desks.map((desk) => (
                <DeskRow
                  key={desk.deskId}
                  desk={desk}
                  commandDraft={commandDrafts[desk.deskId] ?? ''}
                  onCommandDraftChange={onCommandDraftChange}
                  lockCommand={lockCommands[desk.deskId] ?? true}
                  onLockCommandChange={onLockCommandChange}
                  presets={presetMap.get(desk.deskId) ?? []}
                  schedules={scheduleMap.get(desk.deskId) ?? []}
                  isAdmin={isAdmin}
                  isEmployee={isEmployee}
                  canSync={canSync}
                  minHeightDefault={minHeightDefault}
                  maxHeightDefault={maxHeightDefault}
                  activeCommandWindowMs={activeCommandWindowMs}
                  eventValidityMs={eventValidityMs}
                  onMoveDesk={onMoveDesk}
                  onCreatePreset={onCreatePreset}
                  onDeleteSchedule={onDeleteSchedule}
                  onOpenAssignModal={onOpenAssignModal}
                  onOpenScheduleDialog={onOpenScheduleDialog}
                  onOpenPlayback={onOpenPlayback}
                  isMoving={isMoving}
                  isDeletingSchedule={isDeletingSchedule}
                />
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
