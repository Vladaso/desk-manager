import { Slot } from 'expo-router'
import { TamaguiProvider } from '@tamagui/core'
import { config } from '../lib/tamagui.config'
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import * as Network from 'expo-network'
import { AppState, type AppStateStatus, Platform } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { toast, Toaster } from 'sonner-native'
import { AuthProvider } from '../lib/providers/auth-provider'
import { useFonts } from 'expo-font'
import * as SplashScreen from 'expo-splash-screen'

const queryClient = new QueryClient({
  defaultOptions: {
    mutations: {
      onError: (error) => {
        toast.error(error instanceof Error ? error.message : 'Something went wrong')
      },
    },
  },
})

onlineManager.setEventListener((setOnline) => {
  const eventSubscription = Network.addNetworkStateListener((state) => {
    setOnline(!!state.isConnected)
  })
  return eventSubscription.remove
})

SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const [loaded, error] = useFonts({
    '16Segments-Basic': require('../assets/fonts/16Segments-Basic.ttf'),
  })

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync()
    }
  }, [loaded, error])

  const onAppStateChange = (status: AppStateStatus) => {
    if (Platform.OS !== 'web') {
      focusManager.setFocused(status === 'active')
    }
  }

  useEffect(() => {
    const subscription = AppState.addEventListener('change', onAppStateChange)
    return () => subscription.remove()
  })

  if (!loaded && !error) {
    return null
  }

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <GestureHandlerRootView>
          <TamaguiProvider config={config} defaultTheme="light">
            <KeyboardProvider>
              <Slot />
              <StatusBar style="auto" />
            </KeyboardProvider>
            <Toaster />
          </TamaguiProvider>
        </GestureHandlerRootView>
      </AuthProvider>
    </QueryClientProvider>
  )
}
