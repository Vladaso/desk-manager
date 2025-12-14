import { pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { organization } from '../auth/organization'
import { deviceTypeEnum } from '../enums'
import { sql } from 'drizzle-orm'

export const device = pgTable('device', {
  id: text('id').primaryKey().default(sql`gen_random_uuid()`),
  name: text('name').notNull(),
  serialNumber: text('serial_number').notNull().unique(),
  type: deviceTypeEnum('type').notNull(),
  organizationId: text('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' }),
  lastSyncedAt: timestamp('last_synced_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export type Device = typeof device.$inferSelect
export type NewDevice = typeof device.$inferInsert
