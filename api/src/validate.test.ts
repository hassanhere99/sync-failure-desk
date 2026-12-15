import { describe, expect, it } from 'vitest'
import { validate } from './validate.js'

const good = {
  eventId: '3F2504E0-4F89-11D3-9A0C-0305E82C3301',
  recordRef: ' SHIFT-1042 ',
  sourceSystem: 'Rota',
  targetSystem: 'Payroll',
  httpStatus: 422,
  message: ' Employee id not found ',
}

describe('validate', () => {
  it('accepts a good body, trims text and lowercases the id', () => {
    expect(validate(good)).toEqual({
      ok: true,
      value: {
        eventId: '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
        recordRef: 'SHIFT-1042',
        sourceSystem: 'Rota',
        targetSystem: 'Payroll',
        httpStatus: 422,
        message: 'Employee id not found',
      },
    })
  })

  it('treats a missing or null httpStatus as null', () => {
    const { httpStatus: _omitted, ...without } = good
    expect(validate(without)).toMatchObject({ ok: true, value: { httpStatus: null } })
    expect(validate({ ...good, httpStatus: null })).toMatchObject({ ok: true, value: { httpStatus: null } })
  })

  it('reports every bad field at once', () => {
    const result = validate({
      eventId: 'not-a-guid',
      recordRef: '   ',
      sourceSystem: 'x'.repeat(101),
      targetSystem: 7,
      httpStatus: 99,
      message: 'y'.repeat(2001),
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems.map((p) => p.field)).toEqual([
      'eventId',
      'recordRef',
      'sourceSystem',
      'targetSystem',
      'httpStatus',
      'message',
    ])
  })

  it('reports missing fields', () => {
    const result = validate({})
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems).toContainEqual({ field: 'message', problem: 'is required' })
    expect(result.problems).toHaveLength(5)
  })

  it.each([99, 600, 200.5, '200', Number.NaN])('rejects httpStatus %s', (httpStatus) => {
    expect(validate({ ...good, httpStatus }).ok).toBe(false)
  })

  it('accepts the length limits exactly', () => {
    expect(validate({ ...good, recordRef: 'r'.repeat(100), message: 'm'.repeat(2000) }).ok).toBe(true)
  })

  it.each([null, [], 'text', 5])('rejects a non-object body %j', (body) => {
    expect(validate(body)).toEqual({ ok: false, problems: [{ field: 'body', problem: 'must be a JSON object' }] })
  })

  it('does not repeat submitted values in problems', () => {
    const result = validate({ ...good, message: 'secret'.repeat(500) })
    expect(JSON.stringify(result)).not.toContain('secret')
  })
})
