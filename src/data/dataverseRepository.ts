import { STATUSES, type FailurePatch, type NewFailure, type Status, type SyncFailure } from '../domain/types'
import type { FailureRepository } from './repository'

/** Columns of the sfd_syncfailure table. docs/dataverse-table.md describes how to create it. */
export interface SyncFailureRow {
  sfd_syncfailureid: string
  sfd_recordref: string
  sfd_sourcesystem: string
  sfd_targetsystem: string
  sfd_httpstatus?: number | null
  sfd_message: string
  sfd_status: number
  sfd_ownername?: string | null
  sfd_retrycount?: number | null
  sfd_resolutionnote?: string | null
  createdon: string
}

interface OperationResult<T> {
  success: boolean
  data: T
  error?: { message?: string }
  skipToken?: string
  /** Capped at 5000 by Dataverse. */
  count?: number
}

export interface ListOptions {
  select?: string[]
  filter?: string
  orderBy?: string[]
  top?: number
  maxPageSize?: number
  skipToken?: string
  count?: boolean
}

/** The methods this app uses on the service that `pa app add data-source` generates. */
export interface SyncFailureService {
  getAll(options?: ListOptions): Promise<OperationResult<SyncFailureRow[]>>
  get(id: string, options?: ListOptions): Promise<OperationResult<SyncFailureRow>>
  create(row: Partial<SyncFailureRow>): Promise<OperationResult<SyncFailureRow>>
  update(id: string, changes: Partial<SyncFailureRow>): Promise<OperationResult<unknown>>
}

const STATUS_TO_CHOICE: Record<Status, number> = {
  open: 100000000,
  in_progress: 100000001,
  retry_queued: 100000002,
  resolved: 100000003,
  ignored: 100000004,
}

const CHOICE_TO_STATUS = new Map(
  Object.entries(STATUS_TO_CHOICE).map(([status, choice]) => [choice, status as Status]),
)

const COLUMNS: (keyof SyncFailureRow)[] = [
  'sfd_syncfailureid',
  'sfd_recordref',
  'sfd_sourcesystem',
  'sfd_targetsystem',
  'sfd_httpstatus',
  'sfd_message',
  'sfd_status',
  'sfd_ownername',
  'sfd_retrycount',
  'sfd_resolutionnote',
  'createdon',
]

const PAGE_SIZE = 50

function unwrap<T>(result: OperationResult<T>, what: string): T {
  if (!result.success) {
    throw new Error(`Could not ${what}: ${result.error?.message ?? 'Dataverse returned an error'}`)
  }
  return result.data
}

const statusFilter = (status: Status) => `sfd_status eq ${STATUS_TO_CHOICE[status]}`

function toFailure(row: SyncFailureRow): SyncFailure {
  const status = CHOICE_TO_STATUS.get(row.sfd_status)
  if (!status) throw new Error(`Unknown sfd_status value ${row.sfd_status}. Check the choice column.`)
  return {
    id: row.sfd_syncfailureid,
    recordRef: row.sfd_recordref,
    sourceSystem: row.sfd_sourcesystem,
    targetSystem: row.sfd_targetsystem,
    httpStatus: row.sfd_httpstatus ?? null,
    message: row.sfd_message,
    status,
    owner: row.sfd_ownername ?? null,
    retryCount: row.sfd_retrycount ?? 0,
    resolutionNote: row.sfd_resolutionnote ?? null,
    occurredAt: row.createdon,
  }
}

function toChanges(patch: FailurePatch): Partial<SyncFailureRow> {
  const changes: Partial<SyncFailureRow> = {}
  if (patch.status !== undefined) changes.sfd_status = STATUS_TO_CHOICE[patch.status]
  if (patch.owner !== undefined) changes.sfd_ownername = patch.owner
  if (patch.retryCount !== undefined) changes.sfd_retrycount = patch.retryCount
  if (patch.resolutionNote !== undefined) changes.sfd_resolutionnote = patch.resolutionNote
  return changes
}

export function createDataverseRepository(service: SyncFailureService): FailureRepository {
  async function getById(id: string): Promise<SyncFailure> {
    return toFailure(unwrap(await service.get(id, { select: COLUMNS }), 'load the failure'))
  }

  return {
    async list({ status, pageToken }) {
      // No `top`: it would end paging after that many rows in total.
      const result = await service.getAll({
        select: COLUMNS,
        // The key makes the order total, so rows that share a timestamp cannot move between pages.
        orderBy: ['createdon desc', 'sfd_syncfailureid desc'],
        maxPageSize: PAGE_SIZE,
        ...(status && { filter: statusFilter(status) }),
        ...(pageToken && { skipToken: pageToken }),
      })
      return {
        items: unwrap(result, 'load failures').map(toFailure),
        nextPageToken: result.skipToken || null,
      }
    },

    async counts() {
      const entries = await Promise.all(
        STATUSES.map(async (status) => {
          const result = await service.getAll({
            select: ['sfd_syncfailureid'],
            filter: statusFilter(status),
            top: 1,
            count: true,
          })
          unwrap(result, 'count failures')
          if (result.count === undefined) throw new Error('Could not count failures: Dataverse sent no count')
          return [status, result.count] as const
        }),
      )
      return Object.fromEntries(entries) as Record<Status, number>
    },

    async create(input: NewFailure) {
      const result = await service.create({
        sfd_recordref: input.recordRef,
        sfd_sourcesystem: input.sourceSystem,
        sfd_targetsystem: input.targetSystem,
        sfd_httpstatus: input.httpStatus,
        sfd_message: input.message,
        sfd_status: STATUS_TO_CHOICE.open,
        sfd_retrycount: 0,
      })
      return getById(unwrap(result, 'log the failure').sfd_syncfailureid)
    },

    async update(id, patch) {
      unwrap(await service.update(id, toChanges(patch)), 'save the change')
      // Read the row back so the screen shows what was stored, including any change a flow made.
      return getById(id)
    },
  }
}
