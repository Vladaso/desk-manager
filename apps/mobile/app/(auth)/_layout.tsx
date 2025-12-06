import { Redirect, SplashScreen, Stack, usePathname } from 'expo-router'
import { useAuth } from '../../lib/providers/auth-provider'
import { useEffect } from 'react'
import DesksProvider from '@/lib/providers/desks-provider'

export default function AuthLayout() {
  const { user, isLoading } = useAuth()
  const pathname = usePathname()

  useEffect(() => {
    async function hideSplashScreen() {
      await SplashScreen.hideAsync()
    }

    if (!isLoading) {
      hideSplashScreen()
    }
  }, [isLoading])

  if (!user && isLoading) {
    return null
  }

  if (!user) {
    return <Redirect href="/login" />
  }

  if (!user.organization?.id && pathname !== '/onboarding') {
    return <Redirect href="/onboarding" />
  }

  return (
    <DesksProvider>
      <Stack screenOptions={{ headerShown: false }} initialRouteName="(tabs)">
        <Stack.Screen name="account/index" />
        <Stack.Screen name="office-map/index" options={{ presentation: 'containedModal' }} />
      </Stack>
    </DesksProvider>
  )
}
