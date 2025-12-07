// Shared types for desk‑related API responses used by the web app.
// These mirror the shapes returned from the backend `/api/desks` endpoints.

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

// DeskStatusResponse matches the payload returned from `/api/desks/status`.
// It is intentionally simple so that analytics, telemetry and the 3D view can
// all share the same understanding of WiFi2BLE box state.
export type DeskStatusResponse = {
  configured: boolean
  wifiBleBoxUrl?: string | null
  lastSyncedAt?: string | null
  status?: string | null
  polling?: boolean
  deskCount?: number
  pollIntervalSeconds?: number
}
