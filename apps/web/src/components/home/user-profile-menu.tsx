import { useNavigate } from '@tanstack/react-router'
import { format } from 'date-fns'
import { authClient } from '@/lib/auth/client'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Building2,
  LogOut,
  Settings,
  Users,
  Plus,
  Monitor,
  Microchip,
  BarChart,
} from 'lucide-react'
import { Modals } from '@/lib/hooks/useModals'

interface UserProfileMenuProps {
  className?: string
}

export function UserProfileMenu({ className }: UserProfileMenuProps) {
  const { data: session } = authClient.useSession()
  const navigate = useNavigate()
  const { setOpen: setSettingsOpen } = Modals.useSettingsDialog()

  const handleLogout = async () => {
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          navigate({ to: '/login', replace: true })
        },
      },
    })
  }

  const getInitials = (name?: string) => {
    if (!name) return 'U'
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  const getRoleBadgeVariant = (role?: string) => {
    switch (role) {
      case 'owner':
        return 'default'
      case 'admin':
        return 'secondary'
      default:
        return 'outline'
    }
  }

  const capitalizeRole = (role?: string) => {
    if (!role) return ''
    return `${role.charAt(0).toUpperCase()}${role.slice(1)}`
  }

  return (
    <div className={className}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild className="cursor-pointer" data-testid="user-profile-menu">
          <Button
            variant="outline"
            className="h-auto gap-3 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 shadow-lg border-neutral-200 dark:border-neutral-800 px-3 py-2"
          >
            <Avatar className="h-9 w-9">
              <AvatarFallback className="bg-primary text-primary-foreground font-semibold">
                {getInitials(session?.user.name)}
              </AvatarFallback>
            </Avatar>
            <div className="flex flex-col items-start text-left">
              <span className="text-sm font-semibold leading-none">{session?.user.name}</span>
              <span className="text-xs text-muted-foreground mt-1">{session?.user.email}</span>
            </div>
            <Badge variant={getRoleBadgeVariant(session?.user.role)} className="ml-1">
              {capitalizeRole(session?.user.role)}
            </Badge>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>
            <div className="flex flex-col space-y-1">
              <p className="text-sm font-medium">{session?.user.name}</p>
              <p className="text-xs text-muted-foreground">{session?.user.email}</p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
            Organization
          </DropdownMenuLabel>
          <div className="px-2 py-1.5">
            <div className="flex items-center gap-2 text-sm">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium">
                {session?.user.organization?.name || 'No organization'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 ml-6">
              Member since{' '}
              {session?.user.createdAt
                ? format(new Date(session?.user.createdAt), 'MMM yyyy')
                : 'N/A'}
            </p>
          </div>
          <DropdownMenuSeparator />

          {!session?.user.organization && (
            <DropdownMenuItem onClick={() => setSettingsOpen(true, 'organization')}>
              <Plus className="mr-2 h-4 w-4" />
              Create Organization
            </DropdownMenuItem>
          )}

          {session?.user.organization &&
            (session?.user.role === 'owner' || session?.user.role === 'admin') && (
              <>
                <DropdownMenuItem
                  onClick={() => setSettingsOpen(true, 'members')}
                  data-testid="manage-members"
                >
                  <Users className="mr-2 h-4 w-4" />
                  Manage Members
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setSettingsOpen(true, 'analytics')}
                  data-testid="manage-analytics"
                >
                  <BarChart className="mr-2 h-4 w-4" />
                  Analytics
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setSettingsOpen(true, 'desks')}
                  data-testid="manage-desks"
                >
                  <Monitor className="mr-2 h-4 w-4" />
                  Manage Desks
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setSettingsOpen(true, 'devices')}
                  data-testid="manage-devices"
                >
                  <Microchip className="mr-2 h-4 w-4" />
                  Manage Devices
                </DropdownMenuItem>
              </>
            )}

          <DropdownMenuItem
            onClick={() => setSettingsOpen(true, 'settings')}
            data-testid="settings"
          >
            <Settings className="mr-2 h-4 w-4" />
            Settings
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={handleLogout}
            className="text-destructive focus:text-destructive"
            data-testid="sign-out"
          >
            <LogOut className="mr-2 h-4 w-4 text-destructive" />
            Sign Out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
