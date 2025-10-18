import type React from 'react'
import { createContext, useContext } from 'react'
import { authClient } from '../auth/client'
import type { SessionQueryParams } from 'better-auth'

type AuthContextType = {
  user: typeof authClient.$Infer.Session.user | null
  session: typeof authClient.$Infer.Session.session | null
  isLoading: boolean
  refetch: (queryParams?: { query?: SessionQueryParams }) => void
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  isLoading: false,
  refetch: (_?: { query?: SessionQueryParams }) => null,
  signOut: () => Promise.resolve(),
})

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const { data, isPending, refetch } = authClient.useSession()

  const value = {
    user: data?.user ?? null,
    session: data?.session ?? null,
    isLoading: isPending,
    refetch: (queryParams?: { query?: SessionQueryParams }) => refetch(queryParams),
    signOut: async () => {
      await authClient.signOut()
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
