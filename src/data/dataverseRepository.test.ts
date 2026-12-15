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
    const page = await createDataverseRepository(service).list({ status: 'retry_queued' })

    expect(service.getAll).toHaveBeenCalledWith(
      expect.objectContaining({ filter: 'sfd_status eq 100000002', orderBy: ['createdon desc', 'sfd_syncfailureid desc'] }),
    )
    expect(page.items[0]).toMatchObject({ id: 'guid-1', status: 'open', owner: null, retryCount: 0 })
  })

  it('asks for one page of 50 and continues with the skip token', async () => {
    const getAll = vi
      .fn<SyncFailureService['getAll']>()
      .mockResolvedValueOnce({ success: true, data: [row], skipToken: 'next-1' })
      .mockResolvedValueOnce({ success: true, data: [{ ...row, sfd_syncfailureid: 'guid-2' }] })
    const repository = createDataverseRepository(fakeService({ getAll }))

    const first = await repository.list({ status: 'open' })
    const second = await repository.list({ status: 'open', pageToken: first.nextPageToken! })

    const options = {
      maxPageSize: 50,
      filter: 'sfd_status eq 100000000',
      orderBy: ['createdon desc', 'sfd_syncfailureid desc'],
    }
    expect(first.nextPageToken).toBe('next-1')
    expect(getAll).toHaveBeenNthCalledWith(1, expect.objectContaining(options))
    expect(getAll).toHaveBeenNthCalledWith(2, expect.objectContaining({ ...options, skipToken: 'next-1' }))
    expect(getAll.mock.calls[0][0]).not.toHaveProperty('skipToken')
    for (const [call] of getAll.mock.calls) expect(call).not.toHaveProperty('top')
    expect(second.items[0].id).toBe('guid-2')
    expect(second.nextPageToken).toBeNull()
  })

  it('counts each status with a minimal query', async () => {
    const getAll = vi.fn<SyncFailureService['getAll']>(async (options) => ({
      success: true,
      data: [],
      count: Number(options?.filter?.slice(-1)) + 1,
    }))
    const counts = await createDataverseRepository(fakeService({ getAll })).counts()

    expect(counts).toEqual({ open: 1, in_progress: 2, retry_queued: 3, resolved: 4, ignored: 5 })
    expect(getAll).toHaveBeenCalledTimes(5)
    expect(getAll).toHaveBeenCalledWith({
      select: ['sfd_syncfailureid'],
      filter: 'sfd_status eq 100000002',
      top: 1,
      count: true,
    })
  })

  it('fails when Dataverse sends no count', async () => {
    const service = fakeService({ getAll: async () => ({ success: true, data: [] }) })
    await expect(createDataverseRepository(service).counts()).rejects.toThrow(/no count/)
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
    await expect(createDataverseRepository(service).list({})).rejects.toThrow(/Unknown sfd_status/)
  })
})
