import type { DeskReportedState, DeskSnapshotResponse, DeskStatus } from './types'

const normalizeStatus = (status: unknown): DeskStatus => {
  if (status === 'Normal' || status === 'Collision' || status === 'PowerOff') {
    return status
  }
  return 'Unknown'
}

export const mapSnapshotToReportedState = (
  snapshot: DeskSnapshotResponse,
  options: { online?: boolean } = {}
): DeskReportedState => {
  const { online = true } = options
  const state = snapshot.state ?? ({} as DeskSnapshotResponse['state'])

  return {
    positionMm: state?.position_mm ?? 0,
    speedMms: state?.speed_mms ?? 0,
    status: normalizeStatus(state?.status),
    flags: {
      isPositionLost: state?.isPositionLost,
      isOverloadProtectionUp: state?.isOverloadProtectionUp,
      isOverloadProtectionDown: state?.isOverloadProtectionDown,
      isAntiCollision: state?.isAntiCollision,
    },
    usage: {
      activationsCounter: snapshot.usage?.activationsCounter,
      sitStandCounter: snapshot.usage?.sitStandCounter,
    },
    lastErrors: snapshot.lastErrors ?? [],
    online,
    capturedAt: new Date(),
    raw: snapshot as Record<string, unknown>,
  }
}
