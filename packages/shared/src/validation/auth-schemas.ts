import { z } from 'zod'

export const loginValidationSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
})

export const signupValidationSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
})
