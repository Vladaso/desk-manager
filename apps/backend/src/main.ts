import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { auth } from './lib/auth/auth'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import type { ExtendedContext } from './types'
import { authMiddleware } from './middleware/auth-middleware'
import { organizationsRouter } from './routers/organizations'
import { desksRouter } from './routers/desks'
import { meRouter } from './routers/me'
import { deviceGatewayRouter } from './routers/deviceGateway'
import { devicesRouter } from './routers/devices'
import { analyticsRouter } from './routers/analytics'
import { initializeDeskPolling } from './lib/desks/polling-manager'

const app = new Hono<ExtendedContext>()
  .use(logger())
  .use(
    cors({
      origin: (origin) => origin,
      allowHeaders: ['Content-Type', 'Authorization'],
      allowMethods: ['POST', 'GET', 'PUT', 'DELETE', 'OPTIONS'],
      exposeHeaders: ['Content-Length'],
      maxAge: 600,
      credentials: true,
    })
  )
  .get('/health', (c) => {
    return c.json({ message: 'OK' })
  })
  .on(['POST', 'GET'], '/api/auth/*', (c) => {
    return auth.handler(c.req.raw)
  })
  .basePath('/api')
  .route('/device-gateway', deviceGatewayRouter)
  .use(authMiddleware)
  .route('/organizations', organizationsRouter)
  .route('/desks', desksRouter)
  .route('/me', meRouter)
  .route('/devices', devicesRouter)
  .route('/analytics', analyticsRouter)

export type BackendRouterType = typeof app

initializeDeskPolling().catch((error) => {
  const message = error instanceof Error ? error.message : 'Failed to initialize desk polling'
  console.warn(`[DeskPolling] ${message}`)
})

serve(
  {
    fetch: app.fetch,
    port: parseInt(process.env.PORT as string, 10) || 3000,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`)
  }
)
