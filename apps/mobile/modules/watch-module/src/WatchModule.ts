import { NativeModule, requireNativeModule } from 'expo'

import type { WatchModuleEvents } from './WatchModule.types'

declare class WatchModule extends NativeModule<WatchModuleEvents> {
  startListening(): void
  disableListening(): void
  sendToWatch(data: Record<string, unknown>): Promise<Record<string, unknown>>
}

// This call loads the native module object from the JSI.
export default requireNativeModule<WatchModule>('WatchModule')
