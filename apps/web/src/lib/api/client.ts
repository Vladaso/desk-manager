import type { BackendRouterType } from '@desk-manager/shared'
import { hc } from 'hono/client'

export const client = hc<BackendRouterType>(`${import.meta.env.VITE_BACKEND_URL as string}/`, {
  init: {
    credentials: 'include',
  },
})
