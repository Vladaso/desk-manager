import { z } from 'zod'

export const getDeskSchema = z.object({
  deskId: z.string(),
})

export const assignDeskSchema = z.object({
  userId: z.string().nullable(),
})
