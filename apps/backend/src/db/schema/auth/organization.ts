import { integer, text, timestamp } from 'drizzle-orm/pg-core'
import { authSchema } from '../schemas'

export const organization = authSchema.table('organization', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  wifiBleBoxUrl: text('wifi_ble_box_url'),
  wifiBleStatus: text('wifi_ble_status').default('not_configured'),
  wifiBleLastSyncedAt: timestamp('wifi_ble_last_synced_at'),
  pollIntervalSeconds: integer('poll_interval_seconds').default(5).notNull(),
  createdAt: timestamp('created_at').notNull(),
  metadata: text('metadata'),
})
