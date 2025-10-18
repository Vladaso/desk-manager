import { Shield, Wrench, Sparkles, User as UserIcon } from 'lucide-react'

export const getRoleIcon = (role: string) => {
  switch (role) {
    case 'admin':
      return <Shield className="h-4 w-4" />
    case 'employee':
      return <Wrench className="h-4 w-4" />
    case 'cleaner':
      return <Sparkles className="h-4 w-4" />
    default:
      return <UserIcon className="h-4 w-4" />
  }
}

export const getRoleBadgeVariant = (role?: string) => {
  switch (role) {
    case 'admin':
      return 'default' as const
    case 'employee':
      return 'secondary' as const
    default:
      return 'outline' as const
  }
}

export const capitalizeRole = (role?: string) => {
  if (!role) return ''
  return `${role.charAt(0).toUpperCase()}${role.slice(1)}`
}

export const formatSerialNumber = (value: string) => {
  // Remove all non-alphanumeric characters
  const clean = value.replace(/[^A-Za-z0-9]/g, '').toUpperCase()

  // Split into parts: 4 letters, then 3 groups of 4 digits
  const letters = clean.slice(0, 4)
  const digits1 = clean.slice(4, 8)
  const digits2 = clean.slice(8, 12)
  const digits3 = clean.slice(12, 16)

  // Build formatted string
  let formatted = letters
  if (digits1) formatted += `-${digits1}`
  if (digits2) formatted += `-${digits2}`
  if (digits3) formatted += `-${digits3}`

  return formatted
}
