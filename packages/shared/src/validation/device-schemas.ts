import { z } from 'zod'

export const addDeviceSchema = z.object({
  name: z.string().min(1, 'Name is required').max(50, 'Name must be less than 50 characters'),
  serialNumber: z
    .string()
    .min(1, 'Serial number is required')
    .regex(/^[A-Z]{4}-\d{4}-\d{4}-\d{4}$/, 'Invalid format. Use: TYPE-2345-2345-2345'),
})

export const baseDevicePayloadSchema = z
  .object({
    serial: z.string().min(1, 'Serial number is required'),
    time: z.number(),
  })
  .catchall(z.any())
