import { beforeEach, describe, expect, it } from 'vitest'
import { StatusBadge } from './index'

interface FakeStatus {
  raw: number | null
  formatted?: string
  options?: { Label: string; Value: number }[]
  displayName?: string
}

function fakeContext(status: FakeStatus, isVisible = true) {
  return {
    mode: { isVisible },
    parameters: {
      status: {
        raw: status.raw,
        formatted: status.formatted,
        attributes: {
          DisplayName: status.displayName,
          Options: status.options ?? [],
        },
      },
    },
  } as unknown as ComponentFramework.Context<never>
}

describe('StatusBadge', () => {
  let container: HTMLDivElement
  let control: StatusBadge

  const render = (status: FakeStatus, isVisible = true) => {
    control.updateView(fakeContext(status, isVisible) as never)
    return container.querySelector('span') as HTMLSpanElement
  }

  beforeEach(() => {
    container = document.createElement('div')
    control = new StatusBadge()
    control.init(fakeContext({ raw: null }) as never, () => {}, {}, container)
  })

  it('shows the label from the column metadata with the colour for its value', () => {
    const badge = render({ raw: 100000001, formatted: 'In Bearbeitung' })
    expect(badge.textContent).toBe('In Bearbeitung')
    expect(badge.classList.contains('in_progress')).toBe(true)
  })

  it('falls back to the option list when formatted is empty', () => {
    const badge = render({
      raw: 100000003,
      formatted: '',
      options: [{ Label: 'Done', Value: 100000003 }],
    })
    expect(badge.textContent).toBe('Done')
    expect(badge.classList.contains('resolved')).toBe(true)
  })

  it('shows an unknown value with the neutral style', () => {
    const badge = render({ raw: 7, formatted: 'Archived' })
    expect(badge.textContent).toBe('Archived')
    expect(badge.className).toBe('SyncFailureDesk-StatusBadge')
  })

  it('shows nothing for an empty value', () => {
    const badge = render({ raw: null, formatted: '' })
    expect(badge.hidden).toBe(true)
    expect(badge.textContent).toBe('')
    expect(badge.hasAttribute('aria-label')).toBe(false)
  })

  it('keeps only the new style after the value changes', () => {
    render({ raw: 100000000, formatted: 'Open' })
    const badge = render({ raw: 100000002, formatted: 'Retry queued' })
    expect(badge.textContent).toBe('Retry queued')
    expect(badge.className).toBe('SyncFailureDesk-StatusBadge retry_queued')
  })

  it('clears the badge when the value becomes empty', () => {
    render({ raw: 100000000, formatted: 'Open' })
    const badge = render({ raw: null })
    expect(badge.hidden).toBe(true)
    expect(badge.textContent).toBe('')
    expect(badge.className).toBe('SyncFailureDesk-StatusBadge')
  })

  it('names the column and value for assistive technology', () => {
    const badge = render({ raw: 100000000, formatted: 'Open', displayName: 'Status' })
    expect(badge.getAttribute('role')).toBe('img')
    expect(badge.getAttribute('aria-label')).toBe('Status: Open')
  })

  it('uses the label alone when the column has no display name', () => {
    const badge = render({ raw: 100000000, formatted: 'Open' })
    expect(badge.getAttribute('aria-label')).toBe('Open')
  })

  it('hides itself when the control is not visible', () => {
    const badge = render({ raw: 100000000, formatted: 'Open' }, false)
    expect(badge.hidden).toBe(true)
  })

  it('does not interpret the label as HTML', () => {
    const badge = render({ raw: 100000000, formatted: '<img src=x onerror=alert(1)>' })
    expect(badge.querySelector('img')).toBeNull()
    expect(badge.textContent).toBe('<img src=x onerror=alert(1)>')
  })

  it('is read-only', () => {
    expect(control.getOutputs()).toEqual({})
  })
})
