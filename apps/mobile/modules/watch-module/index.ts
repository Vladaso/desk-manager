import { NativeModulesProxy, EventEmitter } from 'expo-modules-core'

import WatchModule from './src/WatchModule'

import type { ChangeEventPayload, WatchModuleViewProps } from './src/WatchModule.types'

export function startListening() {
  WatchModule.startListening()
}

export function disableListening() {
  WatchModule.disableListening()
}

/**
 * Send data to the watch app with a reply handler
 * Uses immediate messaging if watch is reachable, otherwise falls back to application context
 * @param data - The data to send to the watch
 * @returns Promise that resolves with the watch's response
 */
export async function sendToWatch(data: Record<string, unknown>): Promise<Record<string, unknown>> {
  return await WatchModule.sendToWatch(data)
}

const emitter = new EventEmitter<{ onChange: ChangeEventPayload }>(
  WatchModule ?? NativeModulesProxy.WatchModule
)

export function addChangeListener(listener: (event: ChangeEventPayload) => void): Subscription {
  return emitter.addListener<ChangeEventPayload>('onChange', listener)
}

export function removeListener() {
  emitter.removeAllListeners('onChange')
}

export { WatchModuleViewProps, ChangeEventPayload }
