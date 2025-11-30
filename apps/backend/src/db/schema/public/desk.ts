import { integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { organization } from '../auth/organization'
import { user } from '../auth/user'

export const desk = pgTable(
  'desk',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    manufacturer: text('manufacturer'),

    positionMm: integer('position_mm'),
    speedMms: integer('speed_mms'),
    status: text('status'),

    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [uniqueIndex('desk_organization_id_unique').on(table.id, table.organizationId)]
)

export type Desk = typeof desk.$inferSelect
