import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { desk } from './desk'

export const deskMetadata = pgTable('desk_metadata', {
  deskId: text('desk_id')
    .primaryKey()
    .references(() => desk.id, { onDelete: 'cascade' }),
  minHeightMm: integer('min_height_mm'),
  maxHeightMm: integer('max_height_mm'),
  nominalSpeedMms: integer('nominal_speed_mms'),
  sitStandThresholdMm: integer('sit_stand_threshold_mm'),
  capabilities: jsonb('capabilities'),
  sensors: jsonb('sensors'),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export type DeskMetadata = typeof deskMetadata.$inferSelect
export type NewDeskMetadata = typeof deskMetadata.$inferInsert
