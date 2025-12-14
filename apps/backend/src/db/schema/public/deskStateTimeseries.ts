import { pgTable } from 'drizzle-orm/pg-core'
import { desk } from './desk'
import { text } from 'drizzle-orm/pg-core'
import { timestamp } from 'drizzle-orm/pg-core'
import { integer } from 'drizzle-orm/pg-core'
import { boolean } from 'drizzle-orm/pg-core'
import { jsonb } from 'drizzle-orm/pg-core'

export const deskStateTimeseries = pgTable('desk_state_timeseries', {
  id: text('id').primaryKey(),
  deskId: text('desk_id')
    .notNull()
    .references(() => desk.id, { onDelete: 'cascade' }),
  occurredAt: timestamp('occurred_at').defaultNow().notNull(),
  positionMm: integer('position_mm'),
  speedMms: integer('speed_mms'),
  status: text('status'),
  isMoving: boolean('is_moving'),
  isOnline: boolean('is_online'),
  isCollision: boolean('is_collision'),
  payload: jsonb('payload').notNull(),
})

export type DeskStateTimeseries = typeof deskStateTimeseries.$inferSelect
export type NewDeskStateTimeseries = typeof deskStateTimeseries.$inferInsert
