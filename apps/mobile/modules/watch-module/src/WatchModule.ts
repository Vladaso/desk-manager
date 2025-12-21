import { requireNativeModule } from 'expo'

declare class WatchModule {
  sendToWatch(data: Record<string, unknown>): void
}

export default requireNativeModule<WatchModule>('WatchModule')
