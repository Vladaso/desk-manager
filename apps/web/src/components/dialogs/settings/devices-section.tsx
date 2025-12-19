import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { addDeviceSchema } from '@desk-manager/shared'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Microchip, RefreshCcw, Trash2 } from 'lucide-react'
import { formatSerialNumber } from './utils'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { client } from '@/lib/api/client'
import type { Device } from '@/db/schema'
import { toast } from 'sonner'
import { zodResolver } from '@hookform/resolvers/zod'
import { Modals } from '@/lib/hooks/useModals'
import { formatDate } from 'date-fns'

interface DevicesSectionProps {
  canManageMembers: boolean
}

export function DevicesSection({ canManageMembers }: DevicesSectionProps) {
  const queryClient = useQueryClient()
  const { setOpen: setConfirmationDialogOpen } = Modals.useConfirmationDialog()

  const addDeviceForm = useForm<z.infer<typeof addDeviceSchema>>({
    resolver: zodResolver(addDeviceSchema),
    defaultValues: {
      name: '',
      serialNumber: '',
    },
  })

  const { data: devices, refetch: refetchDevices } = useQuery<Device[]>({
    queryKey: ['devices'],
    queryFn: async () => {
      const response = await client.api.devices.$get()
      if (!response.ok) {
        throw new Error('Failed to load devices')
      }
      const result = await response.json()
      return result as unknown as Device[]
    },
  })

  const { mutateAsync: addDevice } = useMutation({
    mutationFn: async (data: z.infer<typeof addDeviceSchema>) => {
      const response = await client.api.devices.$post({
        json: data,
      })

      if (!response.ok) {
        throw new Error((await response.json()).message)
      }

      return response.json()
    },
    onSuccess: () => {
      toast.success('Device registered successfully')
      queryClient.invalidateQueries({ queryKey: ['devices'] })
      addDeviceForm.reset()
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to add device')
    },
  })

  const { mutateAsync: removeDevice } = useMutation({
    mutationFn: async (deviceId: string) => {
      const response = await client.api.devices[':deviceId'].$delete({
        param: { deviceId },
      })
      return response.json()
    },
    onSuccess: () => {
      toast.success('Device removed successfully')
      queryClient.invalidateQueries({ queryKey: ['devices'] })
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Failed to remove device')
    },
  })

  const handleAddDevice = async (data: z.infer<typeof addDeviceSchema>) => {
    await addDevice(data)
  }

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h2 className="text-xl font-semibold">Devices</h2>
      </div>

      {canManageMembers && (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Microchip className="h-4 w-4" />
              Register Device
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...addDeviceForm}>
              <form onSubmit={addDeviceForm.handleSubmit(handleAddDevice)} className="space-y-4">
                <FormField
                  control={addDeviceForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Device Name</FormLabel>
                      <FormControl>
                        <Input
                          type="text"
                          placeholder="e.g., Office monitor"
                          data-testid="device-name-input"
                          {...field}
                          value={field.value}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={addDeviceForm.control}
                  name="serialNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Device Serial Number</FormLabel>
                      <FormControl>
                        <Input
                          type="text"
                          placeholder="TYPE-2345-2345-2345"
                          maxLength={19}
                          className="font-mono text-base tracking-wide"
                          data-testid="device-serial-number-input"
                          {...field}
                          value={field.value}
                          onChange={(e) => {
                            const formatted = formatSerialNumber(e.target.value)
                            field.onChange(formatted)
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button
                  type="submit"
                  className="w-full sm:w-auto"
                  data-testid="register-device-button"
                >
                  <Microchip className="mr-2 h-4 w-4" />
                  Register Device
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}

      <Card className="shadow-none">
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold">Registered Devices</CardTitle>
          <Button variant="outline" size="icon" onClick={() => refetchDevices()}>
            <RefreshCcw className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent>
          {devices && devices.length > 0 ? (
            <div className="space-y-2">
              {devices.map((device) => (
                <div
                  key={device.id}
                  className="rounded-lg border bg-card p-4 flex items-center gap-4"
                >
                  <div className="flex-shrink-0">
                    <Microchip className="h-6 w-6 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-base truncate">{device.name}</div>
                    <div className="text-xs text-muted-foreground font-mono mt-1 break-all">
                      SN:{' '}
                      {device.serialNumber ?? <span className="italic text-muted">no serial</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-xs text-muted-foreground mt-1 break-all">
                        <span className="font-medium">Last synced: </span>
                        {device.lastSyncedAt
                          ? formatDate(device.lastSyncedAt, 'dd. MM. yyyy HH:mm')
                          : 'Never'}
                      </div>

                      <div className="text-xs text-muted-foreground mt-1 break-all">
                        <span className="font-medium">Type: </span>
                        {(device.type.charAt(0).toUpperCase() + device.type.slice(1)).replace(
                          '-',
                          ' '
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setConfirmationDialogOpen(
                          true,
                          'Remove Device',
                          `Are you sure you want to remove ${device.name}?`,
                          async () => {
                            await removeDevice(device.id)
                          }
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8 opacity-70">
              <Microchip className="w-10 h-10 mb-3" />
              <p className="text-base text-muted-foreground text-center font-medium">
                No devices registered yet
              </p>
              <p className="text-xs text-muted-foreground mt-2 text-center">
                Devices you register will appear here.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
