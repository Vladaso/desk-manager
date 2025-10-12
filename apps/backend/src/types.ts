import type { Organization } from 'better-auth/plugins'
import type { Role } from '@desk-manager/shared'

export type ExtendedContext = {
  Variables: {
    user: {
      id: string
      email: string
      emailVerified: boolean
      name: string
      image?: string | null | undefined
      role: Role | undefined
      organization: Organization
      createdAt: Date
      updatedAt: Date
    }
    session: {
      id: string
      createdAt: Date
      updatedAt: Date
      userId: string
      expiresAt: Date
      token: string
      ipAddress?: string | null | undefined
      userAgent?: string | null | undefined
    }
  }
}
