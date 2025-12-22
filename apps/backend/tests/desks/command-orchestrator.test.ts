import assert from 'node:assert/strict'
import test from 'node:test'
import { CommandOrchestrator } from '../../src/lib/desks/command-orchestrator'

const createStore = () => {
  const calls: Record<string, unknown[]> = {
    updateCommandStatus: [],
    setDesiredState: [],
    updateDesired: [],
    getShadow: [],
  }

  const store = {
    getShadow: async (deskId: string) => {
      calls.getShadow.push([deskId])
      return null
    },
    updateCommandStatus: async (
      commandId: string,
      status: string,
      options?: { errorCode?: string; errorMessage?: string }
    ) => {
      calls.updateCommandStatus.push([commandId, status, options ?? {}])
    },
    setDesiredState: async (deskId: string, desired: unknown) => {
      calls.setDesiredState.push([deskId, desired])
    },
    updateDesired: async (deskId: string, desired: unknown) => {
      calls.updateDesired.push([deskId, desired])
    },
  }

  return { calls, store }
}

test('CommandOrchestrator marks command succeeded when within tolerance', async () => {
  const { calls, store } = createStore()
  ;(store.getShadow as any) = async () => ({
    reported: { positionMm: 902, status: 'Normal' },
    desired: { commandId: 'cmd-1', positionMm: 900, requestedAt: new Date().toISOString() },
  })

  const orchestrator = new CommandOrchestrator({} as any, store as any)
  await orchestrator.reconcileCommandState('desk-1', { toleranceMm: 5 })

  assert.deepEqual(calls.updateCommandStatus[0]?.slice(0, 2), ['cmd-1', 'succeeded'])
  const desired = (calls.setDesiredState[0] as any[])[1]
  assert.equal(desired.commandId, undefined)
})

test('CommandOrchestrator marks command failed on collision', async () => {
  const { calls, store } = createStore()
  ;(store.getShadow as any) = async () => ({
    reported: { positionMm: 800, status: 'Collision', online: true },
    desired: {
      commandId: 'cmd-1',
      positionMm: 900,
      requestedAt: new Date().toISOString(),
      holdUntil: new Date(Date.now() - 60_000).toISOString(),
    },
  })

  const orchestrator = new CommandOrchestrator({} as any, store as any)
  await orchestrator.reconcileCommandState('desk-1')

  const failed = calls.updateCommandStatus[0] as any[]
  assert.equal(failed[0], 'cmd-1')
  assert.equal(failed[1], 'failed')
  assert.equal(failed[2].errorCode, 'collision')
  const desired = (calls.setDesiredState[0] as any[])[1]
  assert.equal(desired.commandId, undefined)
})

test('CommandOrchestrator keeps command during collision within hold window', async () => {
  const { calls, store } = createStore()
  const now = new Date()
  ;(store.getShadow as any) = async () => ({
    reported: { positionMm: 800, status: 'Collision', online: true },
    desired: {
      commandId: 'cmd-1',
      positionMm: 900,
      requestedAt: now.toISOString(),
      holdUntil: new Date(Date.now() + 60_000).toISOString(),
      lastAssertAt: now.toISOString(),
    },
  })

  const orchestrator = new CommandOrchestrator({} as any, store as any)
  await orchestrator.reconcileCommandState('desk-1')

  assert.equal(calls.updateCommandStatus.length, 0)
  assert.equal(calls.setDesiredState.length, 0)
})

test('CommandOrchestrator marks command failed when hold window expires before reaching target', async () => {
  const { calls, store } = createStore()
  const past = new Date(Date.now() - 60_000).toISOString()
  ;(store.getShadow as any) = async () => ({
    reported: { positionMm: 800, status: 'Normal', online: true },
    desired: {
      commandId: 'cmd-1',
      positionMm: 900,
      requestedAt: new Date().toISOString(),
      holdUntil: past,
    },
  })

  const orchestrator = new CommandOrchestrator({} as any, store as any)
  await orchestrator.reconcileCommandState('desk-1', { toleranceMm: 5 })

  const failed = calls.updateCommandStatus[0] as any[]
  assert.equal(failed[2].errorCode, 'overridden_by_local')
})

test('CommandOrchestrator marks command failed on timeout', async () => {
  const { calls, store } = createStore()
  const startedAt = new Date(Date.now() - 31_000).toISOString()
  ;(store.getShadow as any) = async () => ({
    reported: { positionMm: 800, status: 'Normal', online: true },
    desired: {
      commandId: 'cmd-1',
      positionMm: 900,
      requestedAt: startedAt,
      startedAt,
    },
  })

  const orchestrator = new CommandOrchestrator({} as any, store as any)
  await orchestrator.reconcileCommandState('desk-1')

  const failed = calls.updateCommandStatus[0] as any[]
  assert.equal(failed[2].errorCode, 'timeout')
})

test('CommandOrchestrator does not timeout when hold window is active', async () => {
  const { calls, store } = createStore()
  const startedAt = new Date(Date.now() - 60_000).toISOString()
  const lastAssertAt = new Date().toISOString()
  ;(store.getShadow as any) = async () => ({
    reported: { positionMm: 800, status: 'Normal', online: true },
    desired: {
      commandId: 'cmd-1',
      positionMm: 900,
      requestedAt: startedAt,
      startedAt,
      holdUntil: new Date(Date.now() + 60_000).toISOString(),
      lastAssertAt,
    },
  })

  const orchestrator = new CommandOrchestrator({} as any, store as any)
  await orchestrator.reconcileCommandState('desk-1')

  assert.equal(calls.updateCommandStatus.length, 0)
  assert.equal(calls.setDesiredState.length, 0)
})

test('CommandOrchestrator does nothing when no active command is present', async () => {
  const { calls, store } = createStore()
  ;(store.getShadow as any) = async () => ({
    reported: { positionMm: 800, status: 'Normal', online: true },
    desired: { positionMm: 900, requestedAt: new Date().toISOString() },
  })

  const orchestrator = new CommandOrchestrator({} as any, store as any)
  await orchestrator.reconcileCommandState('desk-1')

  assert.equal(calls.updateCommandStatus.length, 0)
  assert.equal(calls.setDesiredState.length, 0)
})

test('CommandOrchestrator reasserts target during hold window', async () => {
  const { calls, store } = createStore()
  const serviceCalls: unknown[] = []
  ;(store.getShadow as any) = async () => ({
    reported: { positionMm: 800, status: 'Normal', online: true },
    desired: {
      commandId: 'cmd-1',
      positionMm: 900,
      requestedAt: new Date().toISOString(),
      holdUntil: new Date(Date.now() + 60_000).toISOString(),
      lastAssertAt: new Date(Date.now() - 20_000).toISOString(),
    },
  })

  const service = {
    reassertTarget: async (deskId: string, positionMm: number) => {
      serviceCalls.push([deskId, positionMm])
    },
  }

  const orchestrator = new CommandOrchestrator(service as any, store as any)
  await orchestrator.reconcileCommandState('desk-1')

  assert.equal(serviceCalls.length, 1)
  assert.equal(calls.updateDesired.length, 1)
})
