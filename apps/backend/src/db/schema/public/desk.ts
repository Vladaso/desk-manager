import { pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { organization } from '../auth/organization'

export const desk = pgTable('desk', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' }),
  deviceId: text('device_id').notNull().unique(),
  name: text('name').notNull(),
  manufacturer: text('manufacturer'),
  model: text('model'),
  serialNumber: text('serial_number'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export type Desk = typeof desk.$inferSelect
export type NewDesk = typeof desk.$inferInsert
