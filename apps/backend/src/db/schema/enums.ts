import { pgEnum } from 'drizzle-orm/pg-core'

export const deviceTypeEnum = pgEnum('device_type', ['central-controller', 'office-monitor'])

export type DeviceType = (typeof deviceTypeEnum.enumValues)[number]
