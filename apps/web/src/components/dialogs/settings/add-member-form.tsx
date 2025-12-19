import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { addMemberToOrganizationSchema, Roles } from '@desk-manager/shared'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { UserPlus } from 'lucide-react'
import { getRoleIcon, capitalizeRole } from './utils'

interface AddMemberFormProps {
  onSubmit: (data: z.infer<typeof addMemberToOrganizationSchema>) => Promise<void>
}

export function AddMemberForm({ onSubmit }: AddMemberFormProps) {
  const form = useForm<z.infer<typeof addMemberToOrganizationSchema>>({
    resolver: zodResolver(addMemberToOrganizationSchema),
    defaultValues: {
      email: '',
      role: 'employee',
    },
  })

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <UserPlus className="h-4 w-4" />
          Add Member
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(async (data) => {
              await onSubmit(data)
              form.reset()
            })}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-4 items-start">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Email Address</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        placeholder="member@example.com"
                        data-testid="member-email-input"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="min-h-[20px]" />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Role</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a role" />
                        </SelectTrigger>
                      </FormControl>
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
                    <FormMessage className="min-h-[20px]" />
                  </FormItem>
                )}
              />
            </div>
            <Button type="submit" className="w-full sm:w-auto" data-testid="add-member-button">
              <UserPlus className="mr-2 h-4 w-4" />
              Add Member
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
