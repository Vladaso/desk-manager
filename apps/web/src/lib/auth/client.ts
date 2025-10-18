import { createAuthClient } from 'better-auth/react'
import { organizationClient, customSessionClient } from 'better-auth/client/plugins'
import { Roles } from '@desk-manager/shared'
import type { auth } from '../../../../backend/src/lib/auth/auth'

type AuthServerType = typeof auth

export const authClient = createAuthClient({
  baseURL: import.meta.env.VITE_BACKEND_URL,
  plugins: [
    organizationClient({
      ac: Roles.ac,
      roles: Roles.roles,
    }),
    customSessionClient<AuthServerType>(),
  ],
})

export type Session = typeof authClient.$Infer.Session.session
export type User = typeof authClient.$Infer.Session.user
