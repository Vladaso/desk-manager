import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { authClient } from '@/lib/auth/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ShieldAlert } from 'lucide-react'

export const Route = createFileRoute('/non-admin')({
  component: NonAdminPage,
})

function NonAdminPage() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-neutral-50 to-neutral-100 dark:from-neutral-950 dark:to-neutral-900 p-4">
      <div className="w-full max-w-2xl">
        <Card className="shadow-lg">
          <CardHeader className="text-center space-y-4 pb-8">
            <div className="mx-auto w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
              <ShieldAlert className="h-8 w-8 text-amber-600 dark:text-amber-500" />
            </div>
            <div>
              <CardTitle className="text-3xl font-bold tracking-tight">
                Admin Access Required
              </CardTitle>
              <CardDescription className="text-base mt-3">
                This web application is only available to administrators
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-6">
              <h3 className="font-semibold text-amber-900 dark:text-amber-100 mb-3">
                Why am I seeing this?
              </h3>
              <p className="text-sm text-amber-800 dark:text-amber-200 leading-relaxed">
                The Desky web portal is designed exclusively for organization administrators and
                office managers who need to configure desk hardware, manage users, and oversee
                office space settings.
              </p>
            </div>

            <div className="space-y-4">
              <h3 className="font-semibold text-lg">For Regular Users</h3>
              <div className="space-y-3">
                <div className="rounded-lg bg-muted p-4">
                  <h4 className="font-semibold mb-2 text-sm">Mobile App</h4>
                  <p className="text-sm text-muted-foreground">
                    Regular team members should use the Desky mobile application to manage their
                    desk preferences and view desk availability.
                  </p>
                </div>
                <div className="rounded-lg bg-muted p-4">
                  <h4 className="font-semibold mb-2 text-sm">Need Admin Access?</h4>
                  <p className="text-sm text-muted-foreground">
                    If you believe you should have administrator privileges, please contact your
                    organization's current administrator or IT department.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-4 flex flex-col gap-3">
              <Button
                className="w-full cursor-pointer"
                variant="outline"
                size="lg"
                onClick={async () => {
                  await authClient.signOut()
                  navigate({ to: '/login', replace: true })
                }}
              >
                Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
