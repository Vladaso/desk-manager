import { createAuthClient } from 'better-auth/react'
import { expoClient } from '@better-auth/expo/client'
import { organizationClient, customSessionClient } from 'better-auth/client/plugins'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'
import { Roles, type AuthServerType } from '@desk-manager/shared'
import { Env } from '../env'

export const authClient = createAuthClient({
  baseURL: Env.backendUrl,
  plugins: [
    expoClient({
      scheme: Constants.expoConfig?.scheme as string,
      storagePrefix: 'desk-manager',
      storage: SecureStore,
    }),
    organizationClient({
      ac: Roles.ac,
      roles: Roles.roles,
    }),
    customSessionClient<AuthServerType>(),
  ],
})

export type Session = typeof authClient.$Infer.Session.session
export type User = typeof authClient.$Infer.Session.user
