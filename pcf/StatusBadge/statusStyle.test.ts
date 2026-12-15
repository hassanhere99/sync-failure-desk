import { describe, expect, it } from 'vitest'
import { styleFor } from './statusStyle'

describe('styleFor', () => {
  it.each([
    [100000000, 'open'],
    [100000001, 'in_progress'],
    [100000002, 'retry_queued'],
    [100000003, 'resolved'],
  ])('maps %i to %s', (value, style) => {
    expect(styleFor(value)).toBe(style)
  })

  it('leaves Ignored on the neutral style', () => {
    expect(styleFor(100000004)).toBeNull()
  })

  it('returns null for unknown, null and undefined values', () => {
    expect(styleFor(7)).toBeNull()
    expect(styleFor(null)).toBeNull()
    expect(styleFor(undefined)).toBeNull()
  })
})
