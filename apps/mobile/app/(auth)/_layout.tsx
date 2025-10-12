import { Redirect, SplashScreen, Stack } from 'expo-router'
import { useAuth } from '../../lib/providers/auth-provider'
import { useEffect } from 'react'

export default function AuthLayout() {
  const { user, isLoading } = useAuth()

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

  return <Stack screenOptions={{ headerShown: false }} initialRouteName="(tabs)"></Stack>
}
