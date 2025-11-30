import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectItem,
  SelectContent,
  SelectValue,
  SelectTrigger,
} from '@/components/ui/select'
import type { Organization } from '@/db/schema'
import { client } from '@/lib/api/client'
import { cn } from '@/lib/utils'
import { useMutation, useQuery } from '@tanstack/react-query'
import { formatDate } from 'date-fns'
import { Circle, RefreshCcw, X } from 'lucide-react'
import { toast } from 'sonner'

interface DesksSectionProps {
  organization?: Organization
}

export function DesksSection({ organization }: DesksSectionProps) {
  const {
    data: desks,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['desks', organization?.id],
    queryFn: async () => {
      if (!organization?.id) return
      const response = await client.api.desks.$get({
        query: {
          organizationId: organization?.id,
        },
      })

      if (!response.ok) {
        throw new Error('Failed to load desks')
      }

      return await response.json()
    },
  })

  const { data: members } = useQuery({
    queryKey: ['users', organization?.id],
    queryFn: async () => {
      const response = await client.api.organizations.members.$get()

      if (!response.ok) {
        throw new Error('Failed to load members')
      }

      return await response.json()
    },
  })

  const { mutateAsync: assignDesk } = useMutation({
    mutationFn: async (data: { deskId: string; userId: string | null }) => {
      const response = await client.api.desks[':deskId'].assign.$put({
        param: {
          deskId: data.deskId,
        },
        json: {
          userId: data.userId,
        },
      })
      if (!response.ok) {
        throw new Error(((await response.json()) as { message: string }).message)
      }
      return await response.json()
    },
    onSuccess: () => {
      refetch()
      toast.success('Desk updated successfully')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  if (isLoading)
    return <div className="text-sm text-muted-foreground text-center py-6">Loading...</div>

  if (!desks)
    return <div className="text-sm text-muted-foreground text-center py-6">No desks found</div>

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Desks</h2>

        <Button className="mr-6" variant="outline" size="sm" onClick={() => refetch()}>
          <RefreshCcw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      <div className="space-y-4">
        {desks.map((desk) => (
          <Card key={desk.id} className="shadow-none">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-3">
                    <CardTitle>{desk.name}</CardTitle>
                    <div className="flex items-center gap-2">
                      <Circle
                        className={cn(
                          'h-2 w-2 fill-current',
                          desk.status?.toLowerCase() === 'normal'
                            ? 'text-green-500'
                            : 'text-red-500'
                        )}
                      />
                      <div>
                        <p className="text-sm font-medium">{desk.status}</p>
                      </div>
                    </div>
                  </div>
                  <CardDescription>{desk.manufacturer} mm</CardDescription>
                </div>

                <div className="relative">
                  <Select
                    onValueChange={(value) => {
                      assignDesk({ deskId: desk.id, userId: value })
                    }}
                    value={desk.userId ?? ''}
                  >
                    <SelectTrigger className="w-52 h-8 shadow-none">
                      <SelectValue placeholder="Assign user" />
                    </SelectTrigger>
                    <SelectContent>
                      {members?.map((user) => (
                        <SelectItem key={user.userId} value={user.userId}>
                          <Avatar className="w-6 h-6">
                            <AvatarFallback className="bg-black text-white">
                              <p className="text-xs">{user.name.charAt(0)}</p>
                            </AvatarFallback>
                          </Avatar>
                          {user.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {desk.userId && (
                    <Button
                      variant="outline"
                      size="icon"
                      className="absolute right-0 top-0 shadow-none"
                      onClick={() => assignDesk({ deskId: desk.id, userId: null })}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div>
                <p className="text-sm ">
                  <span className="font-medium">Height:</span> {desk.positionMm} mm
                </p>
                <p className="text-sm ">
                  <span className="font-medium">First registered:</span>{' '}
                  {formatDate(desk.createdAt, 'MMM d, yyyy HH:mm')}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
