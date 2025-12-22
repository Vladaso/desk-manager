import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_DAILY_WINDOW_MS,
  getDayToken,
  isDailyScheduleDue,
  isOneTimeScheduleDue,
  scheduledTimeForToday,
} from '../../src/lib/desks/scheduling'

test('getDayToken returns YYYY-MM-DD', () => {
  const token = getDayToken(new Date('2025-02-03T12:00:00.000Z'))
  assert.equal(token, '2025-02-03')
})

test('scheduledTimeForToday uses local day with HH:MM', () => {
  const now = new Date(2025, 0, 1, 12, 0, 0, 0)
  const scheduled = scheduledTimeForToday(now, '09:30')
  assert.equal(scheduled.getFullYear(), 2025)
  assert.equal(scheduled.getMonth(), 0)
  assert.equal(scheduled.getDate(), 1)
  assert.equal(scheduled.getHours(), 9)
  assert.equal(scheduled.getMinutes(), 30)
})

test('isOneTimeScheduleDue returns true when executeAt is in the past', () => {
  const now = new Date('2025-01-01T10:00:00.000Z')
  const executeAt = new Date('2025-01-01T09:59:00.000Z')
  assert.equal(isOneTimeScheduleDue(now, executeAt), true)
})

test('isDailyScheduleDue requires within the window and not already ran today', () => {
  const now = new Date(2025, 0, 1, 9, 0, 0, 0)
  assert.equal(
    isDailyScheduleDue({
      now,
      timeOfDay: '09:00',
      alreadyRanToken: null,
      windowMs: DEFAULT_DAILY_WINDOW_MS,
    }),
    true
  )

  assert.equal(
    isDailyScheduleDue({
      now,
      timeOfDay: '09:00',
      alreadyRanToken: getDayToken(now),
      windowMs: DEFAULT_DAILY_WINDOW_MS,
    }),
    false
  )
})

test('isDailyScheduleDue returns false outside the time window', () => {
  const now = new Date(2025, 0, 1, 11, 0, 0, 0)
  assert.equal(
    isDailyScheduleDue({
      now,
      timeOfDay: '09:00',
      alreadyRanToken: null,
      windowMs: 5_000,
    }),
    false
  )
})
