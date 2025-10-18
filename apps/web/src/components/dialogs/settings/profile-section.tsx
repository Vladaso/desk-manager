import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'

interface User {
  id: string
  name: string
  email: string
  image?: string | null
  emailVerified?: boolean
  createdAt?: Date
  updatedAt?: Date
}

interface ProfileSectionProps {
  user?: User
}

export function ProfileSection({ user }: ProfileSectionProps) {
  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h2 className="text-xl font-semibold">Profile</h2>
      </div>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Account Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {user?.image && (
            <>
              <div className="flex items-center justify-between">
                <div className="text-sm text-muted-foreground">Profile Image</div>
                <img src={user.image} alt={user.name} className="h-10 w-10 rounded-full" />
              </div>
              <Separator />
            </>
          )}
          <div className="flex items-baseline justify-between">
            <div className="text-sm text-muted-foreground">Name</div>
            <p className="text-sm font-medium">{user?.name}</p>
          </div>
          <Separator />
          <div className="flex items-baseline justify-between">
            <div className="text-sm text-muted-foreground">Email</div>
            <p className="text-sm font-medium">{user?.email}</p>
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div className="text-sm text-muted-foreground">Email Verified</div>
            <Badge variant={user?.emailVerified ? 'default' : 'outline'} className="text-xs">
              {user?.emailVerified ? 'Verified' : 'Not Verified'}
            </Badge>
          </div>
          <Separator />
          <div className="flex items-baseline justify-between">
            <div className="text-sm text-muted-foreground">User ID</div>
            <p className="text-xs font-mono text-muted-foreground">{user?.id}</p>
          </div>
          <Separator />
          <div className="flex items-baseline justify-between">
            <div className="text-sm text-muted-foreground">Account Created</div>
            <p className="text-sm font-medium">
              {user?.createdAt
                ? new Date(user.createdAt).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })
                : 'N/A'}
            </p>
          </div>
          <Separator />
          <div className="flex items-baseline justify-between">
            <div className="text-sm text-muted-foreground">Last Updated</div>
            <p className="text-sm font-medium">
              {user?.updatedAt
                ? new Date(user.updatedAt).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })
                : 'N/A'}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
