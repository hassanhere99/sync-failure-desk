import type { SyncFailure } from './types'

export type Reason =
  | 'auth'
  | 'rate_limited'
  | 'duplicate'
  | 'not_found'
  | 'validation'
  | 'timeout'
  | 'upstream'
  | 'unknown'

export interface Classification {
  reason: Reason
  label: string
  /** True when sending the same payload again can succeed without a data fix. */
  retryable: boolean
  hint: string
}

const DETAILS: Record<Reason, Omit<Classification, 'reason'>> = {
  auth: {
    label: 'Credentials rejected',
    retryable: false,
    hint: 'Reconnect the target system or renew its API credentials, then retry.',
  },
  rate_limited: {
    label: 'Rate limited',
    retryable: true,
    hint: 'The target system is throttling requests. Retry after a few minutes.',
  },
  duplicate: {
    label: 'Duplicate record',
    retryable: false,
    hint: 'The record already exists in the target. Link the two records or ignore this failure.',
  },
  not_found: {
    label: 'Missing in target',
    retryable: false,
    hint: 'Create or map the referenced record in the target system first.',
  },
  validation: {
    label: 'Invalid data',
    retryable: false,
    hint: 'Correct the field named in the error in the source system.',
  },
  timeout: {
    label: 'Timed out',
    retryable: true,
    hint: 'The target did not answer in time. Check that the record was not created before you retry.',
  },
  upstream: {
    label: 'Target system error',
    retryable: true,
    hint: 'The target system failed. Retry, and contact the vendor if it keeps happening.',
  },
  unknown: {
    label: 'Unclassified',
    retryable: false,
    hint: 'Read the raw error and decide by hand.',
  },
}

function findReason(httpStatus: number | null, message: string): Reason {
  const text = message.toLowerCase()

  if (httpStatus === 401 || httpStatus === 403) return 'auth'
  if (httpStatus === 429) return 'rate_limited'
  if (httpStatus === 408 || httpStatus === 504) return 'timeout'
  if (httpStatus === 404) return 'not_found'
  // Some APIs report duplicates as 400 or 422, so the text is checked before validation.
  if (httpStatus === 409 || /already exists|duplicate/.test(text)) return 'duplicate'
  if (httpStatus === 400 || httpStatus === 422) return 'validation'
  if (httpStatus !== null && httpStatus >= 500) return 'upstream'
  if (httpStatus === null && /timed? ?out|etimedout/.test(text)) return 'timeout'
  if (httpStatus === null && /econnrefused|econnreset|socket hang up/.test(text)) return 'upstream'
  return 'unknown'
}

export function classify(failure: Pick<SyncFailure, 'httpStatus' | 'message'>): Classification {
  const reason = findReason(failure.httpStatus, failure.message)
  return { reason, ...DETAILS[reason] }
}
