import { doublePrecision, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { organization } from '../auth/organization'

export const officeStatsSnapshot = pgTable('office_stats_snapshot', {
  id: text('id').primaryKey().default(sql`gen_random_uuid()`),
  emittingDeviceId: text('emitting_device_id').notNull(),
  organizationId: text('organization_id')
    .notNull()
    .references(() => organization.id, {
      onDelete: 'cascade',
    }),
  temperature: doublePrecision('temperature'),
  humidity: doublePrecision('humidity'),
  lightLevel: doublePrecision('light_level'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export type OfficeStatsSnapshot = typeof officeStatsSnapshot.$inferSelect
export type NewOfficeStatsSnapshot = typeof officeStatsSnapshot.$inferInsert
