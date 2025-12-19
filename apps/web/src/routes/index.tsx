import { createFileRoute } from '@tanstack/react-router'
import { UserProfileMenu } from '@/components/home/user-profile-menu'
import { Desks3DView } from '../components/desks/3d/view'
import DesksProvider from '@/providers/desks-provider'
import DeskDetails from '@/components/desks/details'
import LogoCard from '@/components/home/logo-card'
import VersionCard from '@/components/home/version-card'

export const Route = createFileRoute('/')({
  component: Index,
})

function Index() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-gradient-to-br from-neutral-100 via-neutral-50 to-neutral-100 dark:from-neutral-950 dark:via-neutral-900 dark:to-neutral-950">
      <div className="absolute top-4 left-4 z-10 lg:block hidden">
        <LogoCard />
      </div>

      <DesksProvider>
        {/* Full-screen canvas for future 3D office view */}
        <div className="absolute inset-0 flex items-center justify-center">
          <Desks3DView />
        </div>

        {/* Top-right components */}
        <div className="absolute top-4 right-4 z-10 space-y-3 flex flex-col items-end">
          <UserProfileMenu />
          <DeskDetails />
        </div>

        <div className="absolute bottom-4 left-4 z-10 lg:block hidden">
          <VersionCard />
        </div>

        <div className="absolute bottom-2 justify-center w-full z-10 lg:hidden flex">
          <span className="text-[10px] text-muted-foreground/100">
            Desky v1.0.0 © 2025 All rights reserved
          </span>
        </div>
      </DesksProvider>
    </div>
  )
}
