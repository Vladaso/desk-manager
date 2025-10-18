import type { UseFormReturn } from 'react-hook-form'
import type { z } from 'zod'
import type { addDeviceSchema } from '@desk-manager/shared'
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
import { Microchip } from 'lucide-react'
import { formatSerialNumber } from './utils'

interface DevicesSectionProps {
  canManageMembers: boolean
  addDeviceForm: UseFormReturn<z.infer<typeof addDeviceSchema>>
  onAddDevice: (data: z.infer<typeof addDeviceSchema>) => Promise<void>
}

export function DevicesSection({
  canManageMembers,
  addDeviceForm,
  onAddDevice,
}: DevicesSectionProps) {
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
              <form onSubmit={addDeviceForm.handleSubmit(onAddDevice)} className="space-y-4">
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
                <Button type="submit" className="w-full sm:w-auto">
                  <Microchip className="mr-2 h-4 w-4" />
                  Register Device
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Registered Devices</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground text-center py-6">
            No devices registered yet
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
