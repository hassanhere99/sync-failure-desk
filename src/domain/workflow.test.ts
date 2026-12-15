import { describe, expect, it } from 'vitest'
import type { SyncFailure } from './types'
import { applyAction, blockedReason, MAX_RETRIES } from './workflow'

const failure = (overrides: Partial<SyncFailure> = {}): SyncFailure => ({
  id: '1',
  recordRef: 'SHIFT-1',
  sourceSystem: 'Scheduling',
  targetSystem: 'Payroll',
  httpStatus: 503,
  message: 'Service unavailable',
  status: 'open',
  owner: null,
  retryCount: 0,
  resolutionNote: null,
  occurredAt: '2026-01-01T00:00:00Z',
  ...overrides,
})

describe('workflow', () => {
  it('assigns the failure to whoever takes it', () => {
    expect(applyAction(failure(), { type: 'take' }, 'Aisha')).toEqual({
      status: 'in_progress',
      owner: 'Aisha',
    })
  })

  it('counts each retry', () => {
    expect(applyAction(failure({ retryCount: 1 }), { type: 'retry' }, 'Aisha')).toEqual({
      status: 'retry_queued',
      retryCount: 2,
    })
  })

  it('blocks a blind retry when the data has to be fixed first', () => {
    const invalid = failure({ httpStatus: 422, message: 'Bad cost center' })
    expect(blockedReason(invalid, 'retry')).toMatch(/fix the cause/)
    expect(blockedReason({ ...invalid, status: 'in_progress' }, 'retry')).toBeNull()
  })

  it('stops after the retry limit', () => {
    expect(blockedReason(failure({ retryCount: MAX_RETRIES }), 'retry')).toMatch(/Already retried/)
  })

  it('requires a note to close a failure', () => {
    expect(() => applyAction(failure(), { type: 'resolve', note: '  ' }, 'Aisha')).toThrow(/note/)
  })

  it('keeps the existing owner when someone else closes it', () => {
    const patch = applyAction(failure({ owner: 'Omar' }), { type: 'ignore', note: 'Test row' }, 'Aisha')
    expect(patch).toEqual({ status: 'ignored', owner: 'Omar', resolutionNote: 'Test row' })
  })

  it('leaves a queued retry to the flow, apart from reopening it', () => {
    const queued = failure({ status: 'retry_queued' })
    expect(blockedReason(queued, 'resolve')).not.toBeNull()
    expect(blockedReason(queued, 'reopen')).toBeNull()
  })
})
