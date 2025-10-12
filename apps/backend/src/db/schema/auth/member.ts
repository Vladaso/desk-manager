import { text, timestamp } from 'drizzle-orm/pg-core'
import { authSchema } from '../schemas'
import { organization } from './organization'
import { user } from './user'

export const member = authSchema.table('member', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' }),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  role: text('role').default('member').notNull(),
  createdAt: timestamp('created_at').notNull(),
})
