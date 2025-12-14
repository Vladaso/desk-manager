import { pgTable } from 'drizzle-orm/pg-core'
import { desk } from './desk'
import { text } from 'drizzle-orm/pg-core'
import { user } from '../auth/user'
import { jsonb } from 'drizzle-orm/pg-core'
import { integer } from 'drizzle-orm/pg-core'
import { timestamp } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

export const deskCommand = pgTable('desk_command', {
  id: text('id').primaryKey().default(sql`gen_random_uuid()`),
  deskId: text('desk_id')
    .notNull()
    .references(() => desk.id, { onDelete: 'cascade' }),
  source: text('source').notNull(), // admin | user | cleaning | schedule | system
  requestedByUserId: text('requested_by_user_id').references(() => user.id, {
    onDelete: 'set null',
  }),
  payload: jsonb('payload').notNull(),
  priority: integer('priority').default(100).notNull(),
  status: text('status').default('queued').notNull(),
  idempotencyKey: text('idempotency_key'),
  errorCode: text('error_code'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  expiresAt: timestamp('expires_at'),
})

export type DeskCommand = typeof deskCommand.$inferSelect
export type NewDeskCommand = typeof deskCommand.$inferInsert
