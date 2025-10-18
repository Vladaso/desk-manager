import type { UseFormReturn } from 'react-hook-form'
import type { z } from 'zod'
import type { updateWifi2BleUrlSchema } from '@desk-manager/shared'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Building2, Microchip, RefreshCw, Circle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getRoleIcon, getRoleBadgeVariant, capitalizeRole } from './utils'

interface Organization {
  id: string
  name: string
  slug: string
  logo: string | null
  createdAt: Date
  metadata: string | null
}

interface OrganizationSectionProps {
  organization?: Organization
  userRole?: string
  canManageMembers: boolean
  wifi2BleUrlForm: UseFormReturn<z.infer<typeof updateWifi2BleUrlSchema>>
  isSyncing: boolean
  onUpdateWifi2BleUrl: (data: z.infer<typeof updateWifi2BleUrlSchema>) => Promise<void>
  onManualSync: () => Promise<void>
}

export function OrganizationSection({
  organization,
  userRole,
  canManageMembers,
  wifi2BleUrlForm,
  isSyncing,
  onUpdateWifi2BleUrl,
  onManualSync,
}: OrganizationSectionProps) {
  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h2 className="text-xl font-semibold">General</h2>
      </div>

      {organization && (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Building2 className="h-4 w-4" />
              Organization Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {organization.logo && (
              <>
                <div className="flex items-center justify-between">
                  <div className="text-sm text-muted-foreground">Logo</div>
                  <img
                    src={organization.logo}
                    alt={organization.name}
                    className="h-10 w-10 rounded"
                  />
                </div>
                <Separator />
              </>
            )}
            <div className="flex items-baseline justify-between">
              <div className="text-sm text-muted-foreground">Name</div>
              <p className="text-sm font-medium">{organization.name}</p>
            </div>
            <Separator />
            <div className="flex items-baseline justify-between">
              <div className="text-sm text-muted-foreground">Slug</div>
              <p className="text-sm font-mono text-muted-foreground">{organization.slug}</p>
            </div>
            <Separator />
            <div className="flex items-baseline justify-between">
              <div className="text-sm text-muted-foreground">Organization ID</div>
              <p className="text-xs font-mono text-muted-foreground">{organization.id}</p>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div className="text-sm text-muted-foreground">Your Role</div>
              <Badge variant={getRoleBadgeVariant(userRole)} className="text-xs">
                <span className="flex items-center gap-1">
                  {getRoleIcon(userRole || '')}
                  {capitalizeRole(userRole)}
                </span>
              </Badge>
            </div>
            <Separator />
            <div className="flex items-baseline justify-between">
              <div className="text-sm text-muted-foreground">Created</div>
              <p className="text-sm font-medium">
                {new Date(organization.createdAt).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>
            {organization.metadata && (
              <>
                <Separator />
                <div className="flex flex-col gap-1">
                  <div className="text-sm text-muted-foreground">Metadata</div>
                  <pre className="text-xs font-mono text-muted-foreground bg-muted/30 p-2 rounded overflow-x-auto">
                    {JSON.stringify(JSON.parse(organization.metadata), null, 2)}
                  </pre>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {organization && canManageMembers && (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Microchip className="h-4 w-4" />
              WiFi2BLE Box Configuration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 border rounded-md bg-muted/30">
                <div className="flex items-center gap-3">
                  <Circle
                    className={cn(
                      'h-2 w-2 fill-current',
                      wifi2BleUrlForm.watch('wifi2bleUrl')
                        ? 'text-green-500'
                        : 'text-muted-foreground'
                    )}
                  />
                  <div>
                    <p className="text-sm font-medium">
                      {wifi2BleUrlForm.watch('wifi2bleUrl') ? 'Connected' : 'Not Configured'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Last synced:{' '}
                      {new Date().toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onManualSync}
                  disabled={isSyncing || !wifi2BleUrlForm.watch('wifi2bleUrl')}
                >
                  <RefreshCw className={cn('h-4 w-4', isSyncing && 'animate-spin')} />
                </Button>
              </div>
            </div>

            <Separator />

            <Form {...wifi2BleUrlForm}>
              <form
                onSubmit={wifi2BleUrlForm.handleSubmit(onUpdateWifi2BleUrl)}
                className="space-y-3"
              >
                <FormField
                  control={wifi2BleUrlForm.control}
                  name="wifi2bleUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm">WiFi2BLE Box URL</FormLabel>
                      <FormControl>
                        <Input type="url" placeholder="https://wifi2ble.example.com" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" size="sm">
                  Update URL
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
