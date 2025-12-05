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

const apiCatalog = [
  {
    level: 'public',
    endpoints: [
      { method: 'GET', path: '/', description: 'API catalog' },
      { method: 'GET', path: '/health', description: 'Service health check' },
    ],
  },
  {
    level: 'authenticated',
    endpoints: [
      { method: 'GET', path: '/api/auth/get-session', description: 'Session info' },
      {
        method: 'GET',
        path: '/api/me/desks',
        description: 'List desks assigned to current user',
      },
      {
        method: 'GET',
        path: '/api/me/desk-stats',
        description: 'Sit/stand usage stats for current user',
      },
      { method: 'GET', path: '/api/desks/status', description: 'WiFi2BLE connection metadata' },
      { method: 'GET', path: '/api/desks', description: 'List desk twins/telemetry snapshot' },
      { method: 'GET', path: '/api/desks/:deskId/metadata', description: 'Desk min/max bounds' },
      { method: 'GET', path: '/api/desks/:deskId/commands', description: 'Latest desk command' },
      { method: 'GET', path: '/api/desks/:deskId/assignments', description: 'Desk assignments' },
      {
        method: 'GET',
        path: '/api/desks/:deskId/series',
        description: 'Desk timeseries (recent slice)',
      },
      { method: 'GET', path: '/api/desks/:deskId/presets', description: 'List desk presets' },
      {
        method: 'GET',
        path: '/api/desks/:deskId/preset-schedules',
        description: 'List preset schedules',
      },
      {
        method: 'POST',
        path: '/api/desks/sync',
        description: 'One-shot desk ingest from WiFi2BLE',
      },
      { method: 'GET', path: '/api/desks/:deskId', description: 'Single desk twin' },
    ],
  },
  {
    level: 'admin',
    endpoints: [
      {
        method: 'PUT',
        path: '/api/organizations',
        description: 'Update org metadata/WiFi2BLE URL',
      },
      { method: 'POST', path: '/api/desks/:deskId/move', description: 'Issue move command' },
      {
        method: 'POST',
        path: '/api/desks/:deskId/sync',
        description: 'Refresh desk from simulator',
      },
      {
        method: 'POST',
        path: '/api/desks/:deskId/assign',
        description: 'Assign user to desk',
      },
      {
        method: 'POST',
        path: '/api/desks/:deskId/unassign',
        description: 'Remove user from desk',
      },
      {
        method: 'POST',
        path: '/api/desks/:deskId/presets',
        description: 'Create preset for desk',
      },
      {
        method: 'POST',
        path: '/api/desks/:deskId/preset-schedules',
        description: 'Create preset schedule for desk',
      },
      {
        method: 'DELETE',
        path: '/api/desks/:deskId/preset-schedules/:scheduleId',
        description: 'Delete preset schedule',
      },
    ],
  },
]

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
  .get('/', (c) => {
    return c.json({ catalog: apiCatalog })
  })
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
  .route('/me', meRouter)

export type BackendRouterType = typeof app

serve(
  {
    fetch: app.fetch,
    port: parseInt(process.env.PORT as string, 10) || 3000,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`)
  }
)
