import { NativeModulesProxy, EventEmitter, Platform } from 'expo-modules-core'

import WatchModule from './src/WatchModule'

import type { ChangeEventPayload, WatchModuleViewProps } from './src/WatchModule.types'

const withPlatform = (fn: () => void) => {
  if (Platform.OS === 'android') {
    return
  }

  fn()
}

export function startListening() {
  withPlatform(() => WatchModule.startListening())
}

export function disableListening() {
  withPlatform(() => WatchModule.disableListening())
}

/**
 * Send data to the watch app with a reply handler
 * Uses immediate messaging if watch is reachable, otherwise falls back to application context
 * @param data - The data to send to the watch
 * @returns Promise that resolves with the watch's response
 */
export async function sendToWatch(data: Record<string, unknown>): Promise<Record<string, unknown>> {
  return withPlatform(async () => await WatchModule.sendToWatch(data))
}

const emitter = new EventEmitter<{ onChange: ChangeEventPayload }>(
  WatchModule ?? NativeModulesProxy.WatchModule
)

export function addChangeListener(
  listener: (event: ChangeEventPayload) => void
): EventSubscription {
  return withPlatform(() => emitter.addListener<ChangeEventPayload>('onChange', listener))
}

export function removeListener() {
  withPlatform(() => emitter.removeAllListeners('onChange'))
}

export { WatchModuleViewProps, ChangeEventPayload }
