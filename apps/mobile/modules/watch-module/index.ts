import { Platform } from 'expo-modules-core'

import WatchModule from './src/WatchModule'

/**
 * Send data to the watch app using applicationContext.
 * Data is delivered even when the watch app is not running.
 * @param data - The data to send to the watch
 */
export function sendToWatch(data: Record<string, unknown>): void {
  if (Platform.OS === 'ios') {
    WatchModule.sendToWatch(data)
  }
}
