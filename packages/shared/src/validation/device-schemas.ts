import { z } from 'zod'

export const addDeviceSchema = z.object({
  serialNumber: z
    .string()
    .min(1, 'Serial number is required')
    .regex(/^[A-Z]{4}-\d{4}-\d{4}-\d{4}$/, 'Invalid format. Use: TYPE-2345-2345-2345'),
})
