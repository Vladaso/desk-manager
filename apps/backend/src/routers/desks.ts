import { db } from '@/db/db'
import { desk as deskTable } from '@/db/schema'
import { requiredRole } from '@/middleware/auth-middleware'
import type { ExtendedContext } from '@/types'
import { zValidator } from '@hono/zod-validator'
import { and, desc, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { assignDeskSchema, getDeskSchema } from '@desk-manager/shared'

const router = new Hono<ExtendedContext>()
  .get(
    '/',
    requiredRole('admin'),
    zValidator(
      'query',
      z.object({
        organizationId: z.string(),
      })
    ),
    async (c) => {
      const user = c.get('user')

      if (user.organization.id !== c.req.valid('query').organizationId) {
        return c.json({ message: 'Forbidden' }, 403)
      }

      const desks = await db.query.desk.findMany({
        where: eq(deskTable.organizationId, c.req.valid('query').organizationId),
        orderBy: [desc(deskTable.createdAt)],
      })
      return c.json(desks)
    }
  )
  .get('/:deskId', requiredRole('admin'), zValidator('param', getDeskSchema), async (c) => {
    const user = c.get('user')

    const desk = await db.query.desk.findFirst({
      where: eq(deskTable.id, c.req.valid('param').deskId),
    })

    if (!desk) {
      return c.json({ message: 'Desk not found' }, 404)
    }

    if (desk.organizationId !== user.organization.id) {
      return c.json({ message: 'Forbidden' }, 403)
    }

    return c.json(desk)
  })
  .put(
    '/:deskId/assign',
    requiredRole('admin'),
    zValidator('param', z.object({ deskId: z.string() })),
    zValidator('json', assignDeskSchema),
    async (c) => {
      const user = c.get('user')
      const desk = await db.query.desk.findFirst({
        where: eq(deskTable.id, c.req.valid('param').deskId),
      })

      console.log(c.req.valid('json').userId, 'userId')

      if (!desk) {
        return c.json({ message: 'Desk not found' }, 404)
      }

      if (desk.organizationId !== user.organization.id) {
        return c.json({ message: 'Forbidden' }, 403)
      }

      const existingUserDesk = await db.query.desk.findFirst({
        where: and(
          eq(deskTable.userId, c.req.valid('json').userId ?? ''),
          eq(deskTable.organizationId, user.organization.id)
        ),
      })

      if (existingUserDesk) {
        return c.json({ message: 'User already assigned to to a desk' }, 400)
      }

      const result = await db
        .update(deskTable)
        .set({ userId: c.req.valid('json').userId })
        .where(eq(deskTable.id, c.req.valid('param').deskId))
        .returning()

      return c.json(result[0])
    }
  )

export const desksRouter = router
