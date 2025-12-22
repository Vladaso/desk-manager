import assert from 'node:assert/strict'
import test from 'node:test'
import {
  computeSitStandFromTimeseries,
  msToMinutesRounded,
  toDayKey,
} from '../../src/lib/desks/desk-stats'

test('computeSitStandFromTimeseries ignores gaps larger than 1 hour', () => {
  const rows = [
    { occurredAt: new Date('2025-01-01T09:00:00.000Z'), positionMm: 650 },
    { occurredAt: new Date('2025-01-01T12:30:00.000Z'), positionMm: 750 },
  ]
  const result = computeSitStandFromTimeseries(rows, 700)
  assert.equal(result.sitMs, 0)
  assert.equal(result.standMs, 0)
  assert.equal(result.perDay.size, 0)
})

test('computeSitStandFromTimeseries buckets sit vs stand based on threshold', () => {
  const rows = [
    { occurredAt: new Date('2025-01-01T09:00:00.000Z'), positionMm: 650 }, // sit
    { occurredAt: new Date('2025-01-01T09:30:00.000Z'), positionMm: 800 }, // stand
    { occurredAt: new Date('2025-01-01T10:00:00.000Z'), positionMm: 800 }, // stand
  ]
  const result = computeSitStandFromTimeseries(rows, 700)
  assert.equal(msToMinutesRounded(result.sitMs), 30)
  assert.equal(msToMinutesRounded(result.standMs), 30)

  const key = toDayKey(new Date('2025-01-01T09:00:00.000Z'))
  const bucket = result.perDay.get(key)
  assert.ok(bucket)
  assert.equal(msToMinutesRounded(bucket.sitMs), 30)
  assert.equal(msToMinutesRounded(bucket.standMs), 30)
})

test('computeSitStandFromTimeseries ignores non-increasing timestamps', () => {
  const t = new Date('2025-01-01T09:00:00.000Z')
  const rows = [
    { occurredAt: t, positionMm: 650 },
    { occurredAt: t, positionMm: 750 },
    { occurredAt: new Date('2025-01-01T09:10:00.000Z'), positionMm: 750 },
  ]
  const result = computeSitStandFromTimeseries(rows, 700)
  assert.equal(msToMinutesRounded(result.sitMs), 0)
  assert.equal(msToMinutesRounded(result.standMs), 10)
})
