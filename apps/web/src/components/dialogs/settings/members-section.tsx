import type { z } from 'zod'
import type {
  addMemberToOrganizationSchema,
  updateMemberRoleSchema,
  removeMemberSchema,
} from '@desk-manager/shared'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AddMemberForm } from './add-member-form'
import { MemberTile } from './member-tile'
import { Modals } from '@/lib/hooks/useModals'

interface Member {
  id: string
  name: string
  email: string
  role: string
}

interface MembersSectionProps {
  members?: Member[]
  canManageMembers: boolean
  currentUserEmail?: string
  onAddMember: (data: z.infer<typeof addMemberToOrganizationSchema>) => Promise<void>
  onUpdateRole: (data: z.infer<typeof updateMemberRoleSchema>) => Promise<void>
  onRemoveMember: (data: z.infer<typeof removeMemberSchema>) => Promise<void>
}

export function MembersSection({
  members,
  canManageMembers,
  currentUserEmail,
  onAddMember,
  onUpdateRole,
  onRemoveMember,
}: MembersSectionProps) {
  const { setOpen: setConfirmationDialogOpen } = Modals.useConfirmationDialog()

  const handleRemoveMember = (member: Member) => {
    setConfirmationDialogOpen(
      true,
      'Remove Member',
      `Are you sure you want to remove ${member.name} from the organization?`,
      async () => {
        await onRemoveMember({ memberId: member.id })
      }
    )
  }

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h2 className="text-xl font-semibold">People</h2>
      </div>

      {canManageMembers && <AddMemberForm onSubmit={onAddMember} />}

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Current Members</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {members?.map((member) => {
              const isCurrentUser = currentUserEmail === member.email
              const canModify = canManageMembers && !isCurrentUser

              return (
                <MemberTile
                  key={member.id}
                  member={member}
                  isCurrentUser={isCurrentUser}
                  canModify={canModify}
                  onUpdateRole={onUpdateRole}
                  onRemove={() => handleRemoveMember(member)}
                />
              )
            })}

            <p className="text-xs text-muted-foreground text-center">
              More members will appear here as they join
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
