import { STATUSES, type Status, type SyncFailure } from '../domain/types'
import type { FailureRepository } from './repository'

const HOUR = 60 * 60 * 1000

function seed(now: number): SyncFailure[] {
  const base = { owner: null, retryCount: 0, resolutionNote: null, status: 'open' as const }
  const at = (hoursAgo: number) => new Date(now - hoursAgo * HOUR).toISOString()
  return [
    { ...base, id: 'demo-1', recordRef: 'SHIFT-20418', sourceSystem: 'Scheduling', targetSystem: 'Payroll', httpStatus: 422, message: 'costCenter: value "NYC-07" is not in the allowed list', occurredAt: at(1) },
    { ...base, id: 'demo-2', recordRef: 'SHIFT-20397', sourceSystem: 'Scheduling', targetSystem: 'Payroll', httpStatus: 429, message: 'Too many requests', occurredAt: at(2) },
    { ...base, id: 'demo-3', recordRef: 'EMP-1182', sourceSystem: 'HR', targetSystem: 'Scheduling', httpStatus: 400, message: 'Employee with this badge number already exists', occurredAt: at(5) },
    { ...base, id: 'demo-4', recordRef: 'EMP-1175', sourceSystem: 'HR', targetSystem: 'Scheduling', httpStatus: null, message: 'connect ETIMEDOUT 10.0.4.12:443', status: 'in_progress', owner: 'Sana Malik', retryCount: 1, occurredAt: at(9) },
    { ...base, id: 'demo-5', recordRef: 'SHIFT-20310', sourceSystem: 'Scheduling', targetSystem: 'Payroll', httpStatus: 401, message: 'Token expired', status: 'resolved', owner: 'Omar Sheikh', resolutionNote: 'Renewed the payroll API key.', occurredAt: at(30) },
  ]
}

export function createDemoRepository(now = Date.now(), pageSize = 50): FailureRepository {
  let rows = seed(now)
  let nextId = rows.length + 1

  return {
    async list({ status, pageToken }) {
      const matching = rows
        .filter((row) => !status || row.status === status)
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id))
      const start = Number(pageToken ?? 0)
      const end = start + pageSize
      return { items: matching.slice(start, end), nextPageToken: end < matching.length ? String(end) : null }
    },
    async counts() {
      return Object.fromEntries(
        STATUSES.map((status) => [status, rows.filter((row) => row.status === status).length]),
      ) as Record<Status, number>
    },
    async create(input) {
      const row: SyncFailure = {
        ...input,
        id: `demo-${nextId++}`,
        status: 'open',
        owner: null,
        retryCount: 0,
        resolutionNote: null,
        occurredAt: new Date().toISOString(),
      }
      rows = [row, ...rows]
      return row
    },
    async update(id, patch) {
      const current = rows.find((row) => row.id === id)
      if (!current) throw new Error('That failure no longer exists.')
      const updated = { ...current, ...patch }
      rows = rows.map((row) => (row.id === id ? updated : row))
      return updated
    },
  }
}
