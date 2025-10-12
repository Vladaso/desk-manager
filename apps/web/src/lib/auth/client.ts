import { createAuthClient } from 'better-auth/react'
import { organizationClient, customSessionClient } from 'better-auth/client/plugins'
import { Roles, type AuthServerType } from '@desk-manager/shared'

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
