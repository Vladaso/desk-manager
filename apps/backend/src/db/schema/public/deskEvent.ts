import { pgTable } from 'drizzle-orm/pg-core'
import { desk } from './desk'
import { text } from 'drizzle-orm/pg-core'
import { jsonb } from 'drizzle-orm/pg-core'
import { timestamp } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

export const deskEvent = pgTable('desk_event', {
  id: text('id').primaryKey().default(sql`gen_random_uuid()`),
  deskId: text('desk_id')
    .notNull()
    .references(() => desk.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull(),
  occurredAt: timestamp('occurred_at').defaultNow().notNull(),
  correlationId: text('correlation_id'),
})

export type DeskEvent = typeof deskEvent.$inferSelect
export type NewDeskEvent = typeof deskEvent.$inferInsert
