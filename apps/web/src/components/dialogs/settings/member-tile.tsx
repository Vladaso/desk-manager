import type { z } from 'zod'
import type { updateMemberRoleSchema, removeMemberSchema } from '@desk-manager/shared'
import { Roles } from '@desk-manager/shared'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { User as UserIcon, X } from 'lucide-react'
import { getRoleIcon, getRoleBadgeVariant, capitalizeRole } from './utils'

interface MemberTileProps {
  member: {
    id: string
    name: string
    email: string
    role: string
  }
  isCurrentUser: boolean
  canModify: boolean
  onUpdateRole: (data: z.infer<typeof updateMemberRoleSchema>) => Promise<void>
  onRemove: (data: z.infer<typeof removeMemberSchema>) => void
}

export function MemberTile({
  member,
  isCurrentUser,
  canModify,
  onUpdateRole,
  onRemove,
}: MemberTileProps) {
  return (
    <div className="flex items-center justify-between p-3 border rounded-md">
      <div className="flex items-center gap-3">
        <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
          <UserIcon className="h-4 w-4 text-primary" />
        </div>
        <div>
          <p className="text-sm font-medium">
            {member.name}
            {isCurrentUser && <span className="text-xs text-muted-foreground ml-1">(You)</span>}
          </p>
          <p className="text-xs text-muted-foreground">{member.email}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {canModify ? (
          <Select
            value={member.role}
            onValueChange={async (newRole) => {
              await onUpdateRole({
                memberId: member.id,
                role: newRole as z.infer<typeof updateMemberRoleSchema>['role'],
              })
            }}
          >
            <SelectTrigger className="w-32 h-8">
              <SelectValue>
                <div className="flex items-center gap-1.5">
                  {getRoleIcon(member.role)}
                  <span className="text-xs">{capitalizeRole(member.role)}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {Roles.typedList.map((role) => (
                <SelectItem key={role} value={role}>
                  <div className="flex items-center gap-2">
                    {getRoleIcon(role)}
                    {capitalizeRole(role)}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Badge variant={getRoleBadgeVariant(member.role)} className="text-xs">
            <span className="flex items-center gap-1">
              {getRoleIcon(member.role || '')}
              {capitalizeRole(member.role)}
            </span>
          </Badge>
        )}
        {canModify && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onRemove({ memberId: member.id })}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  )
}
