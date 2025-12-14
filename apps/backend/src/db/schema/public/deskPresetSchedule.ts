import { pgTable } from 'drizzle-orm/pg-core'
import { desk } from './desk'
import { text } from 'drizzle-orm/pg-core'
import { user } from '../auth/user'
import { timestamp } from 'drizzle-orm/pg-core'
import { deskPreset } from './deskPreset'
import { sql } from 'drizzle-orm'

export const deskPresetSchedule = pgTable('desk_preset_schedule', {
  id: text('id').primaryKey().default(sql`gen_random_uuid()`),
  deskId: text('desk_id')
    .notNull()
    .references(() => desk.id, { onDelete: 'cascade' }),
  presetId: text('preset_id')
    .notNull()
    .references(() => deskPreset.id, { onDelete: 'cascade' }),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  timeOfDay: text('time_of_day'),
  executeAt: timestamp('execute_at'),
  daysOfWeek: text('days_of_week'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export type DeskPresetSchedule = typeof deskPresetSchedule.$inferSelect
export type NewDeskPresetSchedule = typeof deskPresetSchedule.$inferInsert
