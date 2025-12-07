import type { BackendRouterType } from '../../../../apps/backend/src/main'
import { hc } from 'hono/client'
import { authClient } from '../auth/client'
import { Env } from '../env'

export const client = hc<BackendRouterType>(`${Env.backendUrl}/`, {
  init: {
    credentials: 'omit',
  },
  fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
    const cookies = authClient.getCookie()
    const headers = {
      Cookie: cookies,
      'Content-Type': 'application/json',
    }
    return fetch(input, { ...init, headers, credentials: 'omit' })
  },
})
