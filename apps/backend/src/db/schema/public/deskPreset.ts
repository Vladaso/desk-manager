import { pgTable, text, integer, timestamp } from 'drizzle-orm/pg-core'
import { desk } from './desk'
import { user } from '../auth/user'

export const deskPreset = pgTable('desk_preset', {
  id: text('id').primaryKey(),
  deskId: text('desk_id')
    .notNull()
    .references(() => desk.id, { onDelete: 'cascade' }),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  heightMm: integer('height_mm').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export type DeskPreset = typeof deskPreset.$inferSelect
