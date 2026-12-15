export const STATUSES = ['open', 'in_progress', 'retry_queued', 'resolved', 'ignored'] as const
export type Status = (typeof STATUSES)[number]

export const STATUS_LABELS: Record<Status, string> = {
  open: 'Open',
  in_progress: 'In progress',
  retry_queued: 'Retry queued',
  resolved: 'Resolved',
  ignored: 'Ignored',
}

export interface SyncFailure {
  id: string
  recordRef: string
  sourceSystem: string
  targetSystem: string
  /** Status returned by the target API. Null when the request never got a response. */
  httpStatus: number | null
  message: string
  status: Status
  owner: string | null
  retryCount: number
  resolutionNote: string | null
  occurredAt: string
}

export type NewFailure = Pick<
  SyncFailure,
  'recordRef' | 'sourceSystem' | 'targetSystem' | 'httpStatus' | 'message'
>

export type FailurePatch = Partial<
  Pick<SyncFailure, 'status' | 'owner' | 'retryCount' | 'resolutionNote'>
>
