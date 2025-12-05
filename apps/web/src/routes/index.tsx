import { createFileRoute, Link } from '@tanstack/react-router'
import { Monitor } from 'lucide-react'
import { UserProfileMenu } from '@/components/home/user-profile-menu'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/')({
  component: Index,
})

function Index() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-gradient-to-br from-neutral-100 via-neutral-50 to-neutral-100 dark:from-neutral-950 dark:via-neutral-900 dark:to-neutral-950">
      {/* Full-screen canvas for future 3D office view */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="flex justify-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10 border-2 border-primary/20">
              <Monitor className="h-10 w-10 text-primary/40" />
            </div>
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-muted-foreground/40">3D Office View</h2>
            <p className="text-sm text-muted-foreground/30">
              Coming soon - Interactive desk management
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              <Button asChild size="sm" variant="outline">
                <Link to="/desks">Desk telemetry</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/desks-3d">3D desk view</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Top-right user profile component */}
      <UserProfileMenu className="absolute top-4 right-4 z-10" />
    </div>
  )
}
