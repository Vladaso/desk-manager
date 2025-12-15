import '../globals.css'
import { createRootRouteWithContext, Outlet, redirect } from '@tanstack/react-router'
import { authClient } from '@/lib/auth/client'
import type { QueryClient } from '@tanstack/react-query'
import ModalsProvider from '@/providers/modals-provider'
import { Toaster } from 'sonner'

const RootLayout = () => {
  return (
    <>
      <Outlet />
      <ModalsProvider />
      <Toaster />
    </>
  )
}

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  component: RootLayout,
  beforeLoad: async ({ location }) => {
    const openRoutes = ['/login', '/signup']
    if (openRoutes.includes(location.pathname)) return

    const session = await authClient.getSession()
    if (!session.data) {
      throw redirect({
        to: '/login',
      })
    }

    const onboardingRoutes = ['/onboarding']
    if (!session.data.user.organization?.id && !onboardingRoutes.includes(location.pathname)) {
      throw redirect({
        to: '/onboarding',
      })
    }

    const nonAdminRoutes = ['/non-admin', '/onboarding']
    if (session.data.user.role !== 'admin' && !nonAdminRoutes.includes(location.pathname)) {
      throw redirect({
        to: '/non-admin',
      })
    }
  },
})
