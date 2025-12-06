import { sql } from 'drizzle-orm'
import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { desk } from './desk'
import { integer } from 'drizzle-orm/pg-core'

export const deskShadow = pgTable('desk_shadow', {
  deskId: text('desk_id')
    .primaryKey()
    .references(() => desk.id, { onDelete: 'cascade' }),
  reported: jsonb('reported').default(sql`'{}'::jsonb`).notNull(),
  desired: jsonb('desired').default(sql`'{}'::jsonb`).notNull(),
  version: integer('version').default(0).notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export type DeskShadow = typeof deskShadow.$inferSelect
export type NewDeskShadow = typeof deskShadow.$inferInsert
