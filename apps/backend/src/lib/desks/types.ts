export type DeskStatus = 'Normal' | 'Collision' | 'PowerOff' | 'Unknown'

export type DeskCommandSource = 'admin' | 'employee' | 'cleaning' | 'schedule' | 'system'

export interface DeskStateFlags {
  isPositionLost?: boolean
  isOverloadProtectionUp?: boolean
  isOverloadProtectionDown?: boolean
  isAntiCollision?: boolean
}

export interface DeskReportedState {
  positionMm: number
  speedMms: number
  status: DeskStatus
  flags: DeskStateFlags
  usage: {
    activationsCounter?: number
    sitStandCounter?: number
  }
  lastErrors: Array<{ time_s: number; errorCode: number }>
  online: boolean
  capturedAt: Date
  raw?: Record<string, unknown>
}

export interface DeskDesiredState {
  positionMm?: number
  source: DeskCommandSource
  priority: number
  requestedAt: Date
  idempotencyKey?: string
  commandId?: string
  startedAt?: Date
  lastAssertAt?: Date
  holdUntil?: Date
  metadata?: Record<string, unknown>
}

export interface DeskTwin {
  deskId: string
  reported: DeskReportedState
  desired?: DeskDesiredState
  version: number
  updatedAt: Date
}

export interface DeskSnapshotResponse {
  config: {
    name: string
    manufacturer: string
    [key: string]: unknown
  }
  state: {
    position_mm: number
    speed_mms: number
    status: DeskStatus
    isPositionLost: boolean
    isOverloadProtectionUp: boolean
    isOverloadProtectionDown: boolean
    isAntiCollision: boolean
  }
  usage: {
    activationsCounter: number
    sitStandCounter: number
  }
  lastErrors: Array<{ time_s: number; errorCode: number }>
  [key: string]: unknown
}

export interface DeskCommandResult {
  accepted: boolean
  targetPositionMm: number
  raw: Record<string, unknown>
}
