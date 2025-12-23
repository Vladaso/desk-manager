import assert from 'node:assert/strict'
import test from 'node:test'
import { WiFi2BleRequestError } from '../../src/lib/api/wifi2ble-client'
import { DeskService } from '../../src/lib/desks/desk-service'

const createMocks = () => {
  const calls: Record<string, unknown[]> = {
    updateDeskState: [],
    getShadow: [],
    updateCommandStatus: [],
    createCommand: [],
    setDesiredState: [],
    updateDesired: [],
  }

  const store = {
    getShadow: async (_deskId: string) => {
      calls.getShadow.push([_deskId])
      return null
    },
    updateCommandStatus: async (
      commandId: string,
      status: string,
      options?: { errorCode?: string; errorMessage?: string }
    ) => {
      calls.updateCommandStatus.push([commandId, status, options ?? {}])
    },
    createCommand: async (params: unknown) => {
      calls.createCommand.push([params])
      return 'cmd-new'
    },
    setDesiredState: async (deskId: string, desired: unknown) => {
      calls.setDesiredState.push([deskId, desired])
    },
    updateDesired: async (deskId: string, desired: unknown) => {
      calls.updateDesired.push([deskId, desired])
    },
  }

  const client = {
    updateDeskState: async (deskId: string, payload: unknown) => {
      calls.updateDeskState.push([deskId, payload])
      return { accepted: true, targetPositionMm: 0, raw: {} }
    },
  }

  return { calls, store, client }
}

test('DeskService.sendMoveCommand rejects lower-priority command when higher-priority is active', async () => {
  const { store, client } = createMocks()
  ;(store.getShadow as any) = async () => ({
    desired: { commandId: 'cmd-active', priority: 100, positionMm: 900 },
    reported: { positionMm: 900 },
  })

  const service = new DeskService('org-1', client as any, store as any)

  await assert.rejects(
    () =>
      service.sendMoveCommand({
        deskId: 'desk-1',
        positionMm: 700,
        source: 'schedule',
      }),
    /higher-priority/
  )
})

test('DeskService.sendMoveCommand supersedes existing command when priority is higher or equal', async () => {
  const { calls, store, client } = createMocks()
  ;(store.getShadow as any) = async () => ({
    desired: { commandId: 'cmd-active', priority: 40, positionMm: 900 },
    reported: { positionMm: 880 },
  })

  const service = new DeskService('org-1', client as any, store as any)

  await service.sendMoveCommand({
    deskId: 'desk-1',
    positionMm: 700,
    source: 'employee',
  })

  const canceled = calls.updateCommandStatus.find(
    (entry) => (entry as any[])[0] === 'cmd-active' && (entry as any[])[1] === 'canceled'
  )
  assert.ok(canceled, 'expected existing command to be canceled')
  assert.ok(
    calls.createCommand.length === 1,
    `expected createCommand once, got ${calls.createCommand.length}`
  )
  assert.ok(calls.setDesiredState.length === 1, 'expected desired state to be set')
  assert.ok(calls.updateDeskState.length === 1, 'expected client update to be invoked')

  const running = calls.updateCommandStatus.find(
    (entry) => (entry as any[])[0] === 'cmd-new' && (entry as any[])[1] === 'running'
  )
  assert.ok(running, 'expected new command to be marked running')
})

test('DeskService.sendMoveCommand caps custom holdMs at 10 minutes', async () => {
  const { calls, store, client } = createMocks()
  const service = new DeskService('org-1', client as any, store as any)
  await service.sendMoveCommand({
    deskId: 'desk-1',
    positionMm: 750,
    source: 'admin',
    holdMs: 20 * 60_000,
  })

  const desired = (calls.setDesiredState[0] as any[])[1]
  const requestedAt =
    desired.requestedAt instanceof Date ? desired.requestedAt : new Date(desired.requestedAt)
  const holdUntil =
    desired.holdUntil instanceof Date ? desired.holdUntil : new Date(desired.holdUntil)
  const deltaMs = holdUntil.getTime() - requestedAt.getTime()
  assert.ok(deltaMs <= 10 * 60_000, `expected <=10 minutes, got ${deltaMs}ms`)
  assert.ok(deltaMs >= 9.5 * 60_000, `expected close to 10 minutes, got ${deltaMs}ms`)
})

test('DeskService.sendMoveCommand marks command failed when WiFi2BleClient throws', async () => {
  const { calls, store, client } = createMocks()
  ;(store.getShadow as any) = async () => ({
    desired: { commandId: 'cmd-new' },
  })
  ;(client.updateDeskState as any) = async () => {
    throw new Error('boom')
  }

  const service = new DeskService('org-1', client as any, store as any)

  await assert.rejects(
    () =>
      service.sendMoveCommand({
        deskId: 'desk-1',
        positionMm: 750,
        source: 'employee',
      }),
    /boom/
  )

  const failed = calls.updateCommandStatus.find(
    (entry) => (entry as any[])[0] === 'cmd-new' && (entry as any[])[1] === 'failed'
  )
  assert.ok(failed, 'expected new command to be marked failed')
  assert.ok(calls.updateDesired.length === 1, 'expected desired state to be cleared')
})

test('DeskService.sendMoveCommand maps WiFi2BLE 404 to desk_unreachable', async () => {
  const { calls, store, client } = createMocks()
  ;(store.getShadow as any) = async () => ({
    desired: { commandId: 'cmd-new' },
  })
  ;(client.updateDeskState as any) = async () => {
    throw new WiFi2BleRequestError(404, 'Not Found', '{"error":"Category not found"}')
  }

  const service = new DeskService('org-1', client as any, store as any)

  await assert.rejects(
    () =>
      service.sendMoveCommand({
        deskId: 'desk-1',
        positionMm: 750,
        source: 'employee',
      }),
    /WiFi2BLE request failed/
  )

  const failed = calls.updateCommandStatus.find(
    (entry) => (entry as any[])[0] === 'cmd-new' && (entry as any[])[1] === 'failed'
  ) as any[] | undefined
  assert.ok(failed, 'expected new command to be marked failed')
  assert.equal(failed?.[2]?.errorCode, 'desk_unreachable')
})

test('DeskService.sendMoveCommand reuses active command with matching idempotencyKey', async () => {
  const { calls, store, client } = createMocks()
  ;(store.getShadow as any) = async () => ({
    desired: {
      commandId: 'cmd-active',
      priority: 100,
      positionMm: 800,
      idempotencyKey: 'jog-1',
    },
    reported: { positionMm: 780 },
  })

  const service = new DeskService('org-1', client as any, store as any)

  await service.sendMoveCommand({
    deskId: 'desk-1',
    positionMm: 820,
    source: 'admin',
    idempotencyKey: 'jog-1',
  })

  assert.equal(calls.createCommand.length, 0)
  assert.equal(calls.updateDeskState.length, 1)
  const running = calls.updateCommandStatus.find(
    (entry) => (entry as any[])[0] === 'cmd-active' && (entry as any[])[1] === 'running'
  )
  assert.ok(running, 'expected existing command to be marked running')
  assert.equal(calls.updateDesired.length, 1, 'expected desired state to be updated')
})

const createSyncMocks = () => {
  const calls: Record<string, string[]> = {
    listDeskIds: [],
    getDeskSnapshot: [],
  }

  const store = {
    listActiveDeskIdsByOrganization: async () => [],
    pruneTimeseriesForOrganization: async () => {},
    upsertDeskAndShadow: async ({ deskId }: { deskId: string }) => ({
      deskId,
      reported: {
        positionMm: 0,
        speedMms: 0,
        status: 'Normal',
        flags: {},
        usage: {},
        lastErrors: [],
        online: true,
        capturedAt: new Date(),
      },
      desired: {},
      version: 1,
      updatedAt: new Date(),
    }),
    markDeskOffline: async ({ deskId }: { deskId: string }) => ({
      deskId,
      reported: {
        positionMm: 0,
        speedMms: 0,
        status: 'PowerOff',
        flags: {},
        usage: {},
        lastErrors: [],
        online: false,
        capturedAt: new Date(),
      },
      desired: {},
      version: 1,
      updatedAt: new Date(),
    }),
  }

  const snapshot = {
    config: { name: 'Desk', manufacturer: 'Desk-O-Matic' },
    state: { position_mm: 680, speed_mms: 0, status: 'Normal' },
    usage: { activationsCounter: 1, sitStandCounter: 1 },
    lastErrors: [],
  }

  const client = {
    listDeskIds: async () => {
      calls.listDeskIds.push('call')
      return []
    },
    getDeskSnapshot: async (deskId: string) => {
      calls.getDeskSnapshot.push(deskId)
      return snapshot
    },
  }

  return { calls, store, client }
}

test('DeskService.syncAllDesks keeps cached IDs when list shrinks', async () => {
  const { calls, store, client } = createSyncMocks()
  let callCount = 0
  ;(client.listDeskIds as any) = async () => {
    callCount += 1
    calls.listDeskIds.push(`call-${callCount}`)
    return callCount === 1 ? ['desk-a', 'desk-b', 'desk-c'] : ['desk-a', 'desk-b']
  }

  const service = new DeskService('org-1', client as any, store as any)

  await service.syncAllDesks()
  await service.syncAllDesks()

  const secondCallSnapshots = calls.getDeskSnapshot.slice(3)
  assert.deepEqual(
    secondCallSnapshots.sort(),
    ['desk-a', 'desk-b', 'desk-c'].sort(),
    'expected cached desk IDs to remain in sync list'
  )
})

test('DeskService.syncAllDesks retries listDeskIds once before failing', async () => {
  const { calls, store, client } = createSyncMocks()
  let attempts = 0
  ;(client.listDeskIds as any) = async () => {
    attempts += 1
    calls.listDeskIds.push(`attempt-${attempts}`)
    if (attempts === 1) {
      throw new Error('temporary failure')
    }
    return ['desk-a']
  }

  const service = new DeskService('org-1', client as any, store as any)
  const result = await service.syncAllDesks()

  assert.equal(attempts, 2)
  assert.equal(result.length, 1)
})
