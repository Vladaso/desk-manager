import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import {
  updateOrganizationSchema,
  type removeMemberSchema,
  type updateMemberRoleSchema,
} from '@desk-manager/shared'
import { addDeviceSchema, type addMemberToOrganizationSchema } from '@desk-manager/shared'
import { authClient } from '@/lib/auth/client'
import { client } from '@/lib/api/client'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Building2, Users, Settings, Microchip, Monitor } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Modals } from '@/lib/hooks/useModals'
import { toast } from 'sonner'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MembersSection } from './members-section'
import { OrganizationSection } from './organization-section'
import { ProfileSection } from './profile-section'
import { DevicesSection } from './devices-section'
import { DesksSection } from './desks-section'

export type SettingsDialogSection = 'members' | 'organization' | 'desks' | 'settings' | 'devices'

type DeskStatusResponse = {
  configured: boolean
  wifiBleBoxUrl?: string | null
  lastSyncedAt?: string | null
  status?: string | null
  polling?: boolean
  deskCount?: number
}

export default function SettingsDialog() {
  const queryClient = useQueryClient()
  const { data: session } = authClient.useSession()
  const { open, startingSection, setOpen } = Modals.useSettingsDialog()
  const organizationId = session?.user.organization?.id ?? null

  const addDeviceForm = useForm<z.infer<typeof addDeviceSchema>>({
    resolver: zodResolver(addDeviceSchema),
    defaultValues: {
      serialNumber: '',
    },
  })

  const updateOrganizationForm = useForm<z.infer<typeof updateOrganizationSchema>>({
    resolver: zodResolver(updateOrganizationSchema),
    values: {
      wifiBleBoxUrl: session?.user.organization?.wifiBleBoxUrl || '',
      pollIntervalSeconds: session?.user.organization?.pollIntervalSeconds ?? 5,
    },
  })

  const { data: members } = useQuery({
    queryKey: ['members', session?.user.organization?.id],
    queryFn: async () => {
      const response = await client.api.organizations.members.$get()
      if (!response.ok) return undefined
      const data = await response.json()
      if ('error' in data) return undefined
      return data
    },
    enabled: open,
  })

  const { mutateAsync: addMember } = useMutation({
    mutationFn: async (data: z.infer<typeof addMemberToOrganizationSchema>) => {
      const response = await client.api.organizations.members.$post({
        json: {
          email: data.email,
          role: data.role,
        },
      })
      if (!response.ok) {
        toast.error(await response.json().then((data) => data.message))
        return
      }
      return await response.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', session?.user.organization?.id] })
    },
  })

  const { mutateAsync: updateMemberRole } = useMutation({
    mutationFn: async (data: z.infer<typeof updateMemberRoleSchema>) => {
      const response = await client.api.organizations.members.$put({
        json: {
          memberId: data.memberId,
          role: data.role,
        },
      })
      if (!response.ok) {
        toast.error(await response.json().then((data) => data.message))
        return
      }
      return await response.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', session?.user.organization?.id] })
      toast.success('Member role updated successfully')
    },
  })

  const { mutateAsync: removeMember } = useMutation({
    mutationFn: async (data: z.infer<typeof removeMemberSchema>) => {
      const response = await client.api.organizations.members.$delete({
        json: {
          memberId: data.memberId,
        },
      })
      if (!response.ok) {
        toast.error(await response.json().then((data) => data.message))
        return
      }
      return await response.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', session?.user.organization?.id] })
    },
  })

  const { mutateAsync: updateOrganization } = useMutation({
    mutationFn: async (data: z.infer<typeof updateOrganizationSchema>) => {
      const payload = {
        ...data,
        pollIntervalSeconds:
          data.pollIntervalSeconds === undefined ? undefined : Number(data.pollIntervalSeconds),
      }
      const response = await client.api.organizations.$put({
        json: payload,
      })
      if (!response.ok) {
        toast.error(await response.json().then((data) => data.message))
        return
      }
      return await response.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organization', session?.user.organization?.id] })
      if (organizationId) {
        queryClient.invalidateQueries({ queryKey: ['deskStatus', organizationId] })
      }
      toast.success('Organization updated successfully')
    },
  })

  const { data: deskStatus } = useQuery<DeskStatusResponse>({
    queryKey: ['deskStatus', organizationId],
    queryFn: async () => {
      const response = await client.api.desks.status.$get()
      const result = await response.json()
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to load desk status')
      }
      return result as DeskStatusResponse
    },
    enabled: open && !!organizationId,
  })

  const manualSyncMutation = useMutation({
    mutationFn: async () => {
      const response = await client.api.desks.sync.$post()
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error((result as { message?: string }).message ?? 'Failed to sync desks')
      }
      return result
    },
    onSuccess: () => {
      if (organizationId) {
        queryClient.invalidateQueries({ queryKey: ['deskStatus', organizationId] })
        queryClient.invalidateQueries({ queryKey: ['desks', organizationId] })
      }
      toast.success('Desk sync triggered')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to sync desks')
    },
  })

  const isSyncing = manualSyncMutation.isPending

  const handleAddDevice = async (data: z.infer<typeof addDeviceSchema>) => {
    // TODO: Implement device API endpoint
    console.log('Adding device:', data)
    addDeviceForm.reset()
    toast.success('Device registered successfully')
  }

  const handleManualSync = async () => {
    if (isSyncing) return
    await manualSyncMutation.mutateAsync().catch(() => undefined)
  }

  const sidebarSections = [
    {
      title: 'Account',
      items: [
        {
          id: 'settings',
          label: 'Profile',
          icon: Settings,
        },
      ],
    },
    {
      title: 'Workspace',
      items: [
        {
          id: 'organization',
          label: 'General',
          icon: Building2,
        },
        {
          id: 'members',
          label: 'People',
          icon: Users,
          visible: !!session?.user.organization,
        },
        {
          id: 'desks',
          label: 'Desks',
          icon: Monitor,
          visible: !!session?.user.organization,
        },
        {
          id: 'devices',
          label: 'Devices',
          icon: Microchip,
          visible: !!session?.user.organization,
        },
      ].filter((item) => item.visible !== false),
    },
  ]

  const canManageMembers = session?.user.role === 'owner' || session?.user.role === 'admin'

  return (
    <Dialog open={open} onOpenChange={(open) => setOpen(open, startingSection)}>
      <DialogContent
        className="
          min-w-[95vw] min-h-[90vh] max-w-[95vw] max-h-[90vh] 
          p-0 gap-0 border-none shadow-none
        "
      >
        <div className="flex h-full">
          {/* Sidebar */}
          <div className="w-56 border-r flex flex-col bg-muted/20 rounded-l-lg overflow-hidden">
            <DialogHeader className="px-3 py-3">
              <DialogTitle className="text-base font-semibold">Settings</DialogTitle>
            </DialogHeader>
            <nav className="flex-1 px-3 py-2 space-y-4 overflow-y-auto">
              {sidebarSections.map((section) => (
                <div key={section.title}>
                  <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                    {section.title}
                  </div>
                  <div className="space-y-0.5">
                    {section.items.map((item) => {
                      const Icon = item.icon
                      const isActive = startingSection === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setOpen(true, item.id as SettingsDialogSection)}
                          className={cn(
                            'w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors',
                            isActive
                              ? 'bg-background text-foreground font-medium'
                              : 'text-muted-foreground hover:bg-background/50 hover:text-foreground'
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </nav>
            <div className="px-3 py-3 border-t">
              <div className="space-y-0.5">
                <p className="text-xs text-muted-foreground">
                  Desky <span className="font-mono">v1.0.0</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  © {new Date().getFullYear()} All rights reserved
                </p>
              </div>
            </div>
          </div>

          {/* Content Area */}
          <div className="flex-1 flex flex-col overflow-y-auto max-h-[90vh]">
            <div className="flex-1 p-6">
              {startingSection === 'members' && (
                <MembersSection
                  members={members}
                  canManageMembers={canManageMembers}
                  currentUserEmail={session?.user.email}
                  onAddMember={async (data) => {
                    await addMember(data)
                  }}
                  onUpdateRole={async (data) => {
                    await updateMemberRole(data)
                  }}
                  onRemoveMember={async (data) => {
                    await removeMember(data)
                  }}
                />
              )}

              {startingSection === 'organization' && (
                <OrganizationSection
                  organization={session?.user.organization}
                  userRole={session?.user.role}
                  canManageMembers={canManageMembers}
                  updateOrganizationForm={updateOrganizationForm}
                  isSyncing={isSyncing}
                  deskStatus={deskStatus}
                  pollIntervalSeconds={session?.user.organization?.pollIntervalSeconds ?? 5}
                  onUpdateOrganization={async (data) => {
                    await updateOrganization(data)
                  }}
                  onManualSync={handleManualSync}
                />
              )}

              {startingSection === 'settings' && <ProfileSection user={session?.user} />}

              {startingSection === 'desks' && <DesksSection />}

              {startingSection === 'devices' && (
                <DevicesSection
                  canManageMembers={canManageMembers}
                  addDeviceForm={addDeviceForm}
                  onAddDevice={handleAddDevice}
                />
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
