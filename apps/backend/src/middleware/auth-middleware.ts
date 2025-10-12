import { auth } from '@/lib/auth/auth'
import { Roles, type Role } from '@desk-manager/shared'
import { createMiddleware } from 'hono/factory'

export const authMiddleware = createMiddleware(async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers })

  if (!session) {
    return c.json(
      {
        message: 'Unauthorized',
      },
      401
    )
  }

  c.set('user', session.user)
  c.set('session', session)
  return next()
})

export const requiredRole = (role: Role) => {
  return createMiddleware(async (c, next) => {
    const user = c.get('user')
    if (!user || !user.role) {
      return c.json({ message: 'Unauthorized' }, 401)
    }

    const requiredRoleLevel = Roles.hierarchy[role]
    const hasRequiredAccess = Roles.hierarchy[user.role as Role] >= requiredRoleLevel

    if (!hasRequiredAccess) {
      return c.json({ message: 'Forbidden' }, 403)
    }

    return next()
  })
}
