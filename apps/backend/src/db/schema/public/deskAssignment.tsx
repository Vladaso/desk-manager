import { pgTable } from 'drizzle-orm/pg-core'
import { desk } from './desk'
import { text } from 'drizzle-orm/pg-core'
import { user } from '../auth/user'
import { timestamp } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

export const deskAssignment = pgTable('desk_assignment', {
  id: text('id').primaryKey().default(sql`gen_random_uuid()`),
  deskId: text('desk_id')
    .notNull()
    .references(() => desk.id, { onDelete: 'cascade' }),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  role: text('role').default('member').notNull(),
  status: text('status').default('active').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  releasedAt: timestamp('released_at'),
})

export type DeskAssignment = typeof deskAssignment.$inferSelect
export type NewDeskAssignment = typeof deskAssignment.$inferInsert
