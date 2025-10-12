import { z } from 'zod'
import { Roles } from '../auth/roles'

export const createOrganizationSchema = z.object({
  name: z.string().min(1),
})

export const addMemberToOrganizationSchema = z.object({
  email: z.string().email(),
  role: z.enum(Roles.typedList),
})
