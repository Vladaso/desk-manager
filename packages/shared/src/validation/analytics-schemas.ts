import { z } from 'zod'

export const getDeskSummaryAnalyticsSchema = z.object({
  hours: z.coerce.number().optional(),
})

export const getEnvironmentAnalyticsSchema = z.object({
  hours: z.coerce.number().optional(),
})

export const getSitStandAnalyticsSchema = z.object({
  hours: z.coerce.number().optional(),
})
