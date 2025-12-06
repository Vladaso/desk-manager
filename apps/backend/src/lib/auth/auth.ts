import { betterAuth, type BetterAuthOptions } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { db } from '../../db/db'
import { user } from '../../db/schema/auth/user'
import { session } from '../../db/schema/auth/session'
import { account } from '../../db/schema/auth/account'
import { verification } from '../../db/schema/auth/verification'
import { expo } from '@better-auth/expo'
import { customSession, organization as organizationPlugin } from 'better-auth/plugins'
import { invitation, member, organization } from '@/db/schema'
import { Roles } from '@desk-manager/shared'
import { eq } from 'drizzle-orm'
import { getActiveOrganization } from './organization'

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user,
      session,
      account,
      verification,
      organization,
      member,
      invitation,
    },
  }),
  emailAndPassword: {
    enabled: true,
  },
  trustedOrigins: ['http://localhost:5173', 'http://localhost:5174', 'desk-manager://'],
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const organization = await getActiveOrganization(session.userId)
          return {
            data: {
              ...session,
              activeOrganizationId: organization?.id,
            },
          }
        },
      },
    },
  },
  plugins: [
    expo(),
    organizationPlugin({
      organizationLimit: 1,
      ac: Roles.ac,
      roles: Roles.roles,
      creatorRole: 'admin',
    }),
    customSession(async ({ user, session }) => {
      const userMember = await db.query.member.findFirst({
        where: eq(member.userId, user.id),
      })
      const userOrganization = await db.query.organization.findFirst({
        where: eq(organization.id, userMember?.organizationId ?? ''),
      })

      return {
        user: {
          ...user,
          role: userMember?.role,
          organization: userOrganization,
        },
        session,
      }
    }),
  ],
} satisfies BetterAuthOptions)
