import { db } from '@/db/db'
import { member, organization, user } from '@/db/schema'
import { auth } from '@/lib/auth/auth'
import { getActiveOrganization } from '@/lib/auth/organization'
import { requiredRole } from '@/middleware/auth-middleware'
import type { ExtendedContext } from '@/types'
import {
  addMemberToOrganizationSchema,
  createOrganizationSchema,
  removeMemberSchema,
  updateMemberRoleSchema,
  updateOrganizationSchema,
} from '@desk-manager/shared'
import { zValidator } from '@hono/zod-validator'
import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { refreshOrganizationPoller } from '@/lib/desks/polling-manager'

const router = new Hono<ExtendedContext>()
  .get('/members', requiredRole('admin'), async (c) => {
    try {
      const user = c.get('user')
      const members = await auth.api.listMembers({
        query: {
          organizationId: user.organization.id,
        },
        headers: c.req.raw.headers,
      })

      return c.json(
        members.members.map((member) => ({
          id: member.id,
          userId: member.user.id,
          name: member.user.name,
          email: member.user.email,
          image: member.user.image,
          role: member.role,
          createdAt: member.createdAt,
        }))
      )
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
  .post(
    '/members',
    requiredRole('admin'),
    zValidator('json', addMemberToOrganizationSchema),
    async (c) => {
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
    }
  )
  .put('/', requiredRole('admin'), zValidator('json', updateOrganizationSchema), async (c) => {
    try {
      const { name, wifiBleBoxUrl, pollIntervalSeconds } = c.req.valid('json')
      const user = c.get('user')

      const userOrganization = await getActiveOrganization(user.id)
      if (!userOrganization) {
        return c.json({ message: 'Organization not found' }, 404)
      }

      const payload: Record<string, unknown> = {}
      if (name) payload.name = name
      if (wifiBleBoxUrl) payload.wifiBleBoxUrl = wifiBleBoxUrl
      if (pollIntervalSeconds !== undefined) {
        payload.pollIntervalSeconds = pollIntervalSeconds
      }

      await db.update(organization).set(payload).where(eq(organization.id, userOrganization.id))

      await refreshOrganizationPoller(userOrganization.id)

      return c.json({ message: 'Organization updated successfully' })
    } catch (error) {
      console.error(error)
      return c.json(
        { message: 'Failed to update organization', error: (error as Error).message },
        500
      )
    }
  })
  .put('/members', requiredRole('admin'), zValidator('json', updateMemberRoleSchema), async (c) => {
    try {
      const { memberId, role } = c.req.valid('json')
      const user = c.get('user')

      // Check if the user is the admin of the organization
      const userOrganization = await getActiveOrganization(user.id)
      const result = await db.query.member.findFirst({
        where: eq(member.id, memberId),
      })

      if (!result) {
        return c.json({ message: 'Member not found' }, 404)
      }

      const memberOrganization = await getActiveOrganization(result.userId)

      if (!memberOrganization) {
        return c.json({ message: 'Member not found in any organization' }, 404)
      }

      if (memberOrganization.id !== userOrganization?.id) {
        return c.json({ message: 'Member is not in the same organization' }, 403)
      }

      // Prevent users from updating their own role
      if (result.userId === user.id) {
        return c.json({ message: 'Cannot update your own role' }, 403)
      }

      await db.update(member).set({ role }).where(eq(member.id, memberId))

      return c.json({ message: 'Member role updated successfully' })
    } catch (error) {
      console.error(error)
      return c.json(
        { message: 'Failed to update member role', error: (error as Error).message },
        500
      )
    }
  })
  .delete('/members', requiredRole('admin'), zValidator('json', removeMemberSchema), async (c) => {
    try {
      const { memberId } = c.req.valid('json')
      const user = c.get('user')

      // Check if the user is the admin of the organization
      const userOrganization = await getActiveOrganization(user.id)
      const result = await db.query.member.findFirst({
        where: eq(member.id, memberId),
      })

      if (!result) {
        return c.json({ message: 'Member not found' }, 404)
      }

      const memberOrganization = await getActiveOrganization(result.userId)

      if (!memberOrganization) {
        return c.json({ message: 'Member not found in any organization' }, 404)
      }

      if (memberOrganization.id !== userOrganization?.id) {
        return c.json({ message: 'Member is not in the same organization' }, 403)
      }

      // Prevent admins from removing themselves
      if (result.userId === user.id) {
        return c.json({ message: 'Cannot remove yourself from the organization' }, 403)
      }

      await db.delete(member).where(eq(member.id, memberId))

      return c.json({ message: 'Member removed successfully' })
    } catch (error) {
      console.error(error)
      return c.json({ message: 'Failed to remove member', error: (error as Error).message }, 500)
    }
  })

export const organizationsRouter = router
