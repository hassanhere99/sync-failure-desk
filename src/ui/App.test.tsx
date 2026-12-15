import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createDemoRepository } from '../data/demoRepository'
import type { FailurePage, FailureRepository } from '../data/repository'
import { App } from './App'

function renderApp(overrides: Partial<FailureRepository> = {}, pageSize?: number) {
  const repository = { ...createDemoRepository(Date.now(), pageSize), ...overrides }
  render(<App repository={repository} user="Aisha" isDemo />)
  return userEvent.setup()
}

describe('App', () => {
  it('takes a failure and then resolves it with a note', async () => {
    const user = renderApp()
    await user.click(await screen.findByRole('button', { name: 'SHIFT-20418' }))

    const detail = screen.getByRole('complementary')
    expect(within(detail).getByText('Invalid data')).toBeInTheDocument()
    expect(within(detail).getByRole('button', { name: 'Queue retry' })).toBeDisabled()

    await user.click(within(detail).getByRole('button', { name: 'Assign to me' }))
    expect(await within(detail).findByText('Aisha')).toBeInTheDocument()
    expect(within(detail).getByRole('button', { name: 'Queue retry' })).toBeEnabled()

    await user.type(within(detail).getByLabelText('What happened?'), 'Fixed the cost center')
    await user.click(within(detail).getByRole('button', { name: 'Resolve' }))
    expect(await within(detail).findByText('Fixed the cost center')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resolved 2' })).toBeInTheDocument()
  })

  it('logs a new failure', async () => {
    const user = renderApp()
    await user.click(screen.getByRole('button', { name: 'Log failure' }))
    await user.type(screen.getByLabelText('Record'), 'EMP-9')
    await user.type(screen.getByLabelText('Source system'), 'HR')
    await user.type(screen.getByLabelText('Target system'), 'Payroll')
    await user.type(screen.getByLabelText('Error message'), 'read ECONNRESET')
    await user.click(screen.getByRole('button', { name: 'Save failure' }))

    const record = await screen.findByRole('button', { name: 'EMP-9' })
    expect(within(record.closest('tr')!).getByText('Target system error')).toBeInTheDocument()
  })

  it('shows a save error and keeps the note', async () => {
    const user = renderApp({
      update: async () => {
        throw new Error('No write privilege')
      },
    })
    await user.click(await screen.findByRole('button', { name: 'SHIFT-20397' }))
    await user.type(screen.getByLabelText('What happened?'), 'Cleared')
    await user.click(screen.getByRole('button', { name: 'Resolve' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No write privilege')
    expect(screen.getByLabelText('What happened?')).toHaveValue('Cleared')
  })

  it('shows the counts from the repository and refreshes them after an action', async () => {
    const user = renderApp()
    expect(await screen.findByRole('button', { name: 'Open 3' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'All 5' })).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'SHIFT-20418' }))
    await user.click(screen.getByRole('button', { name: 'Assign to me' }))

    expect(await screen.findByRole('button', { name: 'Open 2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'In progress 2' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'SHIFT-20418' })).not.toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Details for SHIFT-20418' })).toBeInTheDocument()
  })

  it('loads page one from the repository when the filter changes', async () => {
    const base = createDemoRepository()
    const list = vi.fn(base.list)
    const user = renderApp({ list })
    await screen.findByRole('button', { name: 'SHIFT-20418' })
    expect(list).toHaveBeenLastCalledWith({ status: 'open' })

    await user.click(screen.getByRole('button', { name: /^Resolved/ }))
    expect(await screen.findByRole('button', { name: 'SHIFT-20310' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'SHIFT-20418' })).not.toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith({ status: 'resolved' })

    await user.click(screen.getByRole('button', { name: /^All/ }))
    expect(await screen.findByRole('button', { name: 'EMP-1175' })).toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith({})
  })

  it('ignores a response that arrives after the filter changed', async () => {
    const base = createDemoRepository()
    const pending: ((page: FailurePage) => void)[] = []
    const list = vi.fn((query: Parameters<FailureRepository['list']>[0]) =>
      query.status === 'open'
        ? new Promise<FailurePage>((resolve) => pending.push(resolve))
        : base.list(query),
    )
    const user = renderApp({ list })

    await user.click(screen.getByRole('button', { name: /^Resolved/ }))
    expect(await screen.findByRole('button', { name: 'SHIFT-20310' })).toBeInTheDocument()

    const open = await base.list({ status: 'open' })
    pending.forEach((resolve) => resolve(open))
    await new Promise((resolve) => setTimeout(resolve, 10))

    expect(screen.getByRole('button', { name: 'SHIFT-20310' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'SHIFT-20418' })).not.toBeInTheDocument()
  })

  it('appends the next page without duplicates and hides the button on the last page', async () => {
    const base = createDemoRepository(Date.now(), 2)
    const list = vi.fn(async (query: Parameters<FailureRepository['list']>[0]) => {
      const page = await base.list(query)
      // A row logged meanwhile can shift the next page so it repeats a row already shown.
      if (!query.pageToken) return page
      const [, repeated] = (await base.list({ status: 'open' })).items
      return { ...page, items: [repeated, ...page.items] }
    })
    const user = renderApp({ list }, 2)

    await screen.findByRole('button', { name: 'SHIFT-20397' })
    expect(screen.queryByRole('button', { name: 'EMP-1182' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByRole('button', { name: 'EMP-1182' })).toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith({ status: 'open', pageToken: '2' })
    expect(screen.getAllByRole('button', { name: 'SHIFT-20397' })).toHaveLength(1)
    expect(screen.getAllByRole('row')).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('keeps the rows when Load more fails and lets the user retry', async () => {
    const base = createDemoRepository(Date.now(), 2)
    let fail = true
    const list = vi.fn(async (query: Parameters<FailureRepository['list']>[0]) => {
      if (query.pageToken && fail) throw new Error('Throttled')
      return base.list(query)
    })
    const user = renderApp({ list }, 2)

    await screen.findByRole('button', { name: 'SHIFT-20418' })
    await user.click(screen.getByRole('button', { name: 'Load more' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Throttled')
    expect(screen.getByRole('button', { name: 'SHIFT-20418' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'SHIFT-20397' })).toBeInTheDocument()

    fail = false
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByRole('button', { name: 'EMP-1182' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows an error when page one fails to load', async () => {
    renderApp({
      list: async () => {
        throw new Error('Dataverse is down')
      },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('Dataverse is down')
  })

  it('does not claim the list is empty while another page is waiting', async () => {
    const user = renderApp({}, 1)
    await user.click(await screen.findByRole('button', { name: 'SHIFT-20418' }))
    await user.click(screen.getByRole('button', { name: 'Assign to me' }))

    expect(await screen.findByRole('button', { name: 'In progress 2' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'SHIFT-20418' })).not.toBeInTheDocument()
    expect(screen.queryByText('No failures with this status.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument()
  })
})
