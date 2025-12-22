import { z } from 'zod'

export const getDeskSchema = z.object({
  deskId: z.string(),
})

export const moveDeskSchema = z.object({
  positionMm: z.number().int().min(500).max(1400),
  source: z.enum(['admin', 'employee', 'cleaning', 'schedule', 'system']).optional(),
  priority: z.number().int().min(1).max(1000).optional(),
  idempotencyKey: z.string().max(128).optional(),
  holdSeconds: z.number().int().min(10).max(600).optional(),
})

export const assignDeskSchema = z.object({
  userId: z.string().min(1).optional(),
  email: z.string().email().optional(),
  role: z.string().min(1).max(64).optional(),
})

export const unassignDeskSchema = z.object({
  userId: z.string().min(1),
})

export const presetSchema = z.object({
  heightMm: z.coerce.number().int().min(500).max(1400),
})

export const presetScheduleSchema = z.object({
  presetId: z.string().min(1),
  timeOfDay: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  executeAt: z.string().datetime().optional(),
  daysOfWeek: z.array(z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])).optional(),
})
