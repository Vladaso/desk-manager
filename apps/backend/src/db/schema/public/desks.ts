import { sql } from 'drizzle-orm'
import { boolean, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { organization } from '../auth/organization'
import { user } from '../auth/user'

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

// NOTE: Desk geometry is currently not needed and is commented out
// to keep the schema simple. If spatial positioning or 3D models are
// introduced later, this table can be re-enabled.
//
// export const deskGeometry = pgTable('desk_geometry', {
//   deskId: text('desk_id')
//     .primaryKey()
//     .references(() => desk.id, { onDelete: 'cascade' }),
//   anchor: jsonb('anchor'), // { x, y, z }
//   rotation: jsonb('rotation'), // { yaw, pitch, roll }
//   size: jsonb('size'), // { width, depth, thickness }
//   legLayout: jsonb('leg_layout'),
//   meshRef: text('mesh_ref'),
//   updatedAt: timestamp('updated_at')
//     .defaultNow()
//     .$onUpdate(() => new Date())
//     .notNull(),
// })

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

export const deskCommand = pgTable('desk_command', {
  id: text('id').primaryKey(),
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

export const deskEvent = pgTable('desk_event', {
  id: text('id').primaryKey(),
  deskId: text('desk_id')
    .notNull()
    .references(() => desk.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull(),
  occurredAt: timestamp('occurred_at').defaultNow().notNull(),
  correlationId: text('correlation_id'),
})

export const deskAssignment = pgTable('desk_assignment', {
  id: text('id').primaryKey(),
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

export const deskPreset = pgTable('desk_preset', {
  id: text('id').primaryKey(),
  deskId: text('desk_id')
    .notNull()
    .references(() => desk.id, { onDelete: 'cascade' }),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  heightMm: integer('height_mm').notNull(),
  isDefault: boolean('is_default').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export const deskPresetSchedule = pgTable('desk_preset_schedule', {
  id: text('id').primaryKey(),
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

export type Desk = typeof desk.$inferSelect
export type NewDesk = typeof desk.$inferInsert

export type DeskShadow = typeof deskShadow.$inferSelect
export type DeskCommand = typeof deskCommand.$inferSelect
