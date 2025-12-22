import type { BackendRouterType } from '../../../../backend/src/main'
import { hc } from 'hono/client'

const configuredBackendUrl = (import.meta.env.VITE_BACKEND_URL as string | undefined) ?? ''
const defaultBackendUrl = import.meta.env.DEV
  ? 'http://localhost:3000'
  : typeof window !== 'undefined'
    ? window.location.origin
    : ''

const backendBaseUrl = (configuredBackendUrl || defaultBackendUrl).replace(/\/+$/, '')

export const client = hc<BackendRouterType>(`${backendBaseUrl}/`, {
  init: {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
  },
})
