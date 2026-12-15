import { describe, expect, it, vi } from 'vitest'
import {
  createDataverseRepository,
  type SyncFailureRow,
  type SyncFailureService,
} from './dataverseRepository'

const row: SyncFailureRow = {
  sfd_syncfailureid: 'guid-1',
  sfd_recordref: 'SHIFT-1',
  sfd_sourcesystem: 'Scheduling',
  sfd_targetsystem: 'Payroll',
  sfd_message: 'Too many requests',
  sfd_httpstatus: 429,
  sfd_status: 100000000,
  createdon: '2026-01-01T00:00:00Z',
}

function fakeService(overrides: Partial<SyncFailureService> = {}): SyncFailureService {
  return {
    getAll: vi.fn(async () => ({ success: true, data: [row] })),
    get: vi.fn(async () => ({ success: true, data: row })),
    create: vi.fn(async () => ({ success: true, data: row })),
    update: vi.fn(async () => ({ success: true, data: undefined })),
    ...overrides,
  }
}

describe('createDataverseRepository', () => {
  it('filters on the server and fills in empty columns', async () => {
    const service = fakeService()
    const [failure] = await createDataverseRepository(service).list({ status: 'retry_queued' })

    expect(service.getAll).toHaveBeenCalledWith(
      expect.objectContaining({ filter: 'sfd_status eq 100000002', orderBy: ['createdon desc'] }),
    )
    expect(failure).toMatchObject({ id: 'guid-1', status: 'open', owner: null, retryCount: 0 })
  })

  it('sends only changed columns, including ones being cleared, then reads the row back', async () => {
    const service = fakeService()
    await createDataverseRepository(service).update('guid-1', { status: 'open', owner: null })

    expect(service.update).toHaveBeenCalledWith('guid-1', {
      sfd_status: 100000000,
      sfd_ownername: null,
    })
    expect(service.get).toHaveBeenCalledWith('guid-1', expect.anything())
  })

  it('turns a failed result into an error', async () => {
    const service = fakeService({
      update: async () => ({ success: false, data: undefined, error: { message: 'No write privilege' } }),
    })
    await expect(
      createDataverseRepository(service).update('guid-1', { status: 'resolved' }),
    ).rejects.toThrow('Could not save the change: No write privilege')
  })

  it('rejects a status value the app does not know', async () => {
    const service = fakeService({
      getAll: async () => ({ success: true, data: [{ ...row, sfd_status: 7 }] }),
    })
    await expect(createDataverseRepository(service).list()).rejects.toThrow(/Unknown sfd_status/)
  })
})
