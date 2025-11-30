import { text, timestamp } from 'drizzle-orm/pg-core'
import { authSchema } from '../schemas'

export const organization = authSchema.table('organization', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  wifiBleBoxUrl: text('wifi_ble_box_url'),
  wifiBleLastSyncedAt: timestamp('wifi_ble_last_synced_at'),
  createdAt: timestamp('created_at').notNull(),
  metadata: text('metadata'),
})

export type Organization = typeof organization.$inferSelect
