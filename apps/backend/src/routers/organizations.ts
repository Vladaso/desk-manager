import { db } from '@/db/db'
import { member, organization, user } from '@/db/schema'
import { auth } from '@/lib/auth/auth'
import { getActiveOrganization } from '@/lib/auth/organization'
import type { ExtendedContext } from '@/types'
import { addMemberToOrganizationSchema, createOrganizationSchema } from '@desk-manager/shared'
import { zValidator } from '@hono/zod-validator'
import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'

const router = new Hono<ExtendedContext>()
  .get('/members', zValidator('query', z.object({ organizationId: z.string() })), async (c) => {
    try {
      const { organizationId } = c.req.valid('query')
      const members = await auth.api.listMembers({
        query: {
          organizationId,
        },
        headers: c.req.raw.headers,
      })

      return c.json(members)
    } catch (error) {
      console.error(error)
      return c.json({ message: 'Failed to list members', error: (error as Error).message }, 500)
    }
  })
  .post('/', zValidator('json', createOrganizationSchema), async (c) => {
    try {
      const { name } = c.req.valid('json')

      const existingOrganization = await getActiveOrganization(c.get('user').id)
      if (existingOrganization) {
        return c.json(
          {
            message: 'User already has an organization',
          },
          400
        )
      }

      const newSlug = name.toLowerCase().replace(/[^a-z0-9]/g, '')
      const exists = await db.query.organization.findFirst({
        where: eq(organization.slug, newSlug),
      })

      if (exists) {
        return c.json(
          {
            message: 'Organization slug already exists',
          },
          400
        )
      }

      const newOrganization = await auth.api.createOrganization({
        body: {
          name,
          slug: newSlug,
        },
        headers: c.req.raw.headers,
      })

      return c.json(newOrganization)
    } catch (error) {
      console.error(error)
      return c.json(
        { message: 'Failed to create organization', error: (error as Error).message },
        500
      )
    }
  })
  .post('/members', zValidator('json', addMemberToOrganizationSchema), async (c) => {
    try {
      const { email, role } = c.req.valid('json')
      const actingUser = c.get('user')

      const organization = await getActiveOrganization(actingUser.id)
      if (!organization) {
        return c.json(
          {
            message: 'Organization not found',
          },
          404
        )
      }

      const newUser = await db.query.user.findFirst({
        where: eq(user.email, email),
      })

      if (!newUser) {
        return c.json(
          {
            message: 'User not found',
          },
          404
        )
      }

      const existingMember = await db.query.member.findFirst({
        where: eq(member.userId, newUser.id),
      })

      if (existingMember) {
        return c.json({ message: 'User has already joined an organization' }, 400)
      }

      await auth.api.addMember({
        body: {
          userId: newUser.id,
          organizationId: organization.id,
          role,
        },
        headers: c.req.raw.headers,
      })

      return c.json({
        message: 'Member added to organization',
      })
    } catch (error) {
      console.error(error)
      return c.json({ message: 'Failed to add member', error: (error as Error).message }, 500)
    }
  })

export const organizationsRouter = router
