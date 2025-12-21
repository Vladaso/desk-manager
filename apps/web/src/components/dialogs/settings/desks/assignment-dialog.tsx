import { useState } from 'react'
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
import type { DeskTwinResponse, OrganizationMember } from '@desk-manager/shared'

type AssignmentDialogProps = {
  isOpen: boolean
  onClose: () => void
  desk?: DeskTwinResponse
  members: OrganizationMember[]
  onAssign: (params: { deskId: string; userId: string; role?: string }) => void
  onUnassign: (params: { deskId: string; userId: string }) => void
  isAssigning: boolean
  isUnassigning: boolean
}

export function AssignmentDialog({
  isOpen,
  onClose,
  desk,
  members,
  onAssign,
  onUnassign,
  isAssigning,
  isUnassigning,
}: AssignmentDialogProps) {
  const [searchInput, setSearchInput] = useState('')

  const selectedAssignments = desk?.assignedTo ?? []
  const assignedUserIds = new Set(selectedAssignments.map((assignment) => assignment.id))
  const filteredMembers = members.filter((member) => {
    const query = searchInput.trim().toLowerCase()
    const matchesQuery =
      !query ||
      member.name.toLowerCase().includes(query) ||
      member.email.toLowerCase().includes(query)
    return matchesQuery && !assignedUserIds.has(member.id)
  })

  const handleClose = () => {
    setSearchInput('')
    onClose()
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => (!open ? handleClose() : null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Manage desk assignments</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium">Desk</p>
            <p className="text-sm text-muted-foreground">{desk?.deskId ?? '—'}</p>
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
                  disabled={isUnassigning}
                  onClick={() =>
                    desk &&
                    onUnassign({
                      deskId: desk.deskId,
                      userId: assignment.id,
                    })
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
              data-testid="assign-user-search"
              placeholder="Search by name or email"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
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
                    disabled={isAssigning}
                    onClick={() =>
                      desk &&
                      onAssign({
                        deskId: desk.deskId,
                        userId: member.userId,
                      })
                    }
                    data-testid="assign-member-button"
                  >
                    Assign
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
