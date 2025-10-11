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
import { Toaster } from 'sonner-native'

const queryClient = new QueryClient()

onlineManager.setEventListener((setOnline) => {
  const eventSubscription = Network.addNetworkStateListener((state) => {
    setOnline(!!state.isConnected)
  })
  return eventSubscription.remove
})

export default function RootLayout() {
  const onAppStateChange = (status: AppStateStatus) => {
    if (Platform.OS !== 'web') {
      focusManager.setFocused(status === 'active')
    }
  }

  useEffect(() => {
    const subscription = AppState.addEventListener('change', onAppStateChange)
    return () => subscription.remove()
  })

  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <TamaguiProvider config={config}>
          <KeyboardProvider>
            <Slot />
            <StatusBar style="auto" />
          </KeyboardProvider>
          <Toaster />
        </TamaguiProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>
  )
}
