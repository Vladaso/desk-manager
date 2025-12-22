import { createAuthClient } from 'better-auth/react'
import { expoClient } from '@better-auth/expo/client'
import { organizationClient, customSessionClient } from 'better-auth/client/plugins'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'
import { Roles, type AuthServerType } from '@desk-manager/shared'
import { Env } from '../env'
import { sendToWatch } from '@/modules/watch-module'

export const authClient = createAuthClient({
  baseURL: Env.backendUrl,
  plugins: [
    expoClient({
      scheme: Constants.expoConfig?.scheme as string,
      storagePrefix: 'desk-manager',
      storage: {
        setItem(key, value) {
          SecureStore.setItem(key, value)

          try {
            if (key === 'desk-manager_cookie') {
              const sessionToken = JSON.parse(value)?.['better-auth.session_token']?.value
              sendToWatch({
                authState: (!!sessionToken).toString(),
                sessionToken: sessionToken ?? '',
              })
            }
          } catch (error) {
            console.error('Error sending to watch', error)
          }
        },
        getItem(key) {
          const value = SecureStore.getItem(key)

          try {
            if (key === 'desk-manager_cookie') {
              const sessionToken = JSON.parse(value ?? '{}')?.['better-auth.session_token']?.value
              sendToWatch({
                authState: (!!sessionToken).toString(),
                sessionToken: sessionToken ?? '',
              })
            }
          } catch (error) {
            console.error('Error sending to watch', error)
          }

          return value
        },
      },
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
