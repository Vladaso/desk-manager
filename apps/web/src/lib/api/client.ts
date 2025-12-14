import type { BackendRouterType } from '../../../../backend/src/main'
import { hc } from 'hono/client'

export const client = hc<BackendRouterType>(`${import.meta.env.VITE_BACKEND_URL as string}/`, {
  init: {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
  },
})
