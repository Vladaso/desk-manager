export type DeskCommandSummary = {
  id: string
  deskId: string
  status: string
  payload?: Record<string, unknown>
  errorCode?: string | null
  errorMessage?: string | null
  updatedAt?: string
  createdAt: string
}

export type DeskEventSummary = {
  id: string
  deskId: string
  type: string
  payload?: Record<string, unknown>
  occurredAt: string
}

export type DeskMetadata = {
  deskId: string
  minHeightMm?: number
  maxHeightMm?: number
  nominalSpeedMms?: number
  capabilities?: Record<string, unknown>
  sensors?: Record<string, unknown>
}

export type DeskTwinResponse = {
  deskId: string
  name: string
  assignedTo?: Array<{ id: string; name: string; email?: string; role?: string }>
  reported: {
    positionMm: number
    speedMms: number
    status: string
    flags?: Record<string, boolean>
    usage?: {
      activationsCounter?: number
      sitStandCounter?: number
    }
    lastErrors?: Array<{ time_s: number; errorCode: number }>
    online: boolean
  }
  desired?: {
    positionMm?: number
    source: string
    priority: number
    requestedAt: string
    commandId?: string
    holdUntil?: string
  }
  version: number
  updatedAt: string
  metadata?: DeskMetadata | null
  latestCommand?: DeskCommandSummary | null
  latestEvent?: DeskEventSummary | null
}

export type DeskListResponse = {
  desks: DeskTwinResponse[]
}

export type OrganizationMember = {
  id: string
  userId: string
  name: string
  email: string
  role: string
}

export type DeskStatusResponse = {
  configured: boolean
  wifiBleBoxUrl?: string | null
  lastSyncedAt?: string | null
  status?: string | null
  polling?: boolean
  deskCount?: number
}

export type DeskPreset = {
  id: string
  deskId: string
  userId?: string | null
  name: string
  heightMm: number
  isDefault: boolean
}

export type DeskPresetSchedule = {
  id: string
  presetId: string
  presetName: string
  heightMm: number
  timeOfDay: string
  executeAt?: string | null
  daysOfWeek?: string | null
  lastExecutedAt?: string | null
}

export type DeskSeriesPoint = {
  occurredAt: string
  positionMm: number
  status: string
  isCollision: boolean
}

export const MIN_HEIGHT_DEFAULT = 680
export const MAX_HEIGHT_DEFAULT = 1320
export const ACTIVE_COMMAND_WINDOW_MS = 30 * 1000
export const EVENT_VALIDITY_MS = 10 * 60 * 1000
