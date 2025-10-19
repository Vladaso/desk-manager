import { z } from 'zod'
import { Roles } from '../auth/roles'

export const createOrganizationSchema = z.object({
  name: z.string().min(1),
})

export const addMemberToOrganizationSchema = z.object({
  email: z.string().email(),
  role: z.enum(Roles.typedList),
})

export const updateOrganizationSchema = z.object({
  name: z.string().min(1, 'Name is required').optional(),
  wifiBleBoxUrl: z.string().url('Please enter a valid URL').min(1, 'URL is required').optional(),
})

export const updateMemberRoleSchema = z.object({
  memberId: z.string(),
  role: z.enum(Roles.typedList).optional(),
})

export const removeMemberSchema = z.object({
  memberId: z.string(),
})
