import { describe, expect, it } from 'vitest'
import { classify } from './classify'

describe('classify', () => {
  it.each([
    [401, 'Token expired', 'auth', false],
    [429, 'Too many requests', 'rate_limited', true],
    [504, 'Gateway timeout', 'timeout', true],
    [404, 'Employee not found', 'not_found', false],
    [409, 'Conflict', 'duplicate', false],
    [422, 'costCenter is not allowed', 'validation', false],
    [503, 'Service unavailable', 'upstream', true],
    [null, 'connect ETIMEDOUT 10.0.4.12:443', 'timeout', true],
    [null, 'read ECONNRESET', 'upstream', true],
    [null, 'something odd', 'unknown', false],
  ])('HTTP %s "%s" is %s', (httpStatus, message, reason, retryable) => {
    expect(classify({ httpStatus, message })).toMatchObject({ reason, retryable })
  })

  it('reads duplicates out of a 400 before calling it invalid data', () => {
    expect(classify({ httpStatus: 400, message: 'Badge already exists' }).reason).toBe('duplicate')
  })
})
