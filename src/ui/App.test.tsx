import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createDemoRepository } from '../data/demoRepository'
import type { FailureRepository } from '../data/repository'
import { App } from './App'

function renderApp(overrides: Partial<FailureRepository> = {}) {
  const repository = { ...createDemoRepository(), ...overrides }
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
})
