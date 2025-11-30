import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { auth } from './lib/auth/auth'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import type { ExtendedContext } from './types'
import { authMiddleware } from './middleware/auth-middleware'
import { organizationsRouter } from './routers/organizations'
import { DeskPoller } from './lib/desks/poller'
import { desksRouter } from './routers/desks'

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
  .use(authMiddleware)
  .basePath('/api')
  .route('/organizations', organizationsRouter)
  .route('/desks', desksRouter)

export type BackendRouterType = typeof app

serve(
  {
    fetch: app.fetch,
    port: parseInt(process.env.PORT as string, 10) || 3000,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`)

    const poller = new DeskPoller()
    poller.start()

    process.on('SIGINT', () => {
      poller.stop()
      process.exit(0)
    })
  }
)
