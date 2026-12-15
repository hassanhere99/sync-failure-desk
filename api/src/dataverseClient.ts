import type { FailureInput } from './validate.js'

export interface ClientDeps {
  /** Origin of the environment, for example https://org.crm.dynamics.com */
  baseUrl: string
  fetch: (url: string, init: RequestInit) => Promise<Response>
  getToken: (scope: string) => Promise<string>
  sleep: (ms: number) => Promise<void>
}

export type CreateResult =
  | { outcome: 'created' | 'duplicate'; requestId: string | null }
  | { outcome: 'busy'; retryAfterSeconds: number; status: number; requestId: string | null }
  | { outcome: 'error'; status: number | null; requestId: string | null }

const OPEN = 100000000
const MAX_ATTEMPTS = 3
const MAX_TOTAL_WAIT_MS = 15_000
const DEFAULT_WAIT_MS = 1_000
const REQUEST_TIMEOUT_MS = 10_000

/** Retry-After is either a number of seconds or an HTTP date. Returns milliseconds, or null if unusable. */
export function parseRetryAfter(value: string | null): number | null {
  if (value === null) return null
  const text = value.trim()
  if (/^\d+$/.test(text)) return Number(text) * 1000
  const date = Date.parse(text)
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now())
}

export async function createFailure(deps: ClientDeps, input: FailureInput): Promise<CreateResult> {
  const token = await deps.getToken(`${deps.baseUrl}/.default`)
  const url = `${deps.baseUrl}/api/data/v9.2/sfd_syncfailures(${input.eventId})`
  const body = JSON.stringify({
    sfd_recordref: input.recordRef,
    sfd_sourcesystem: input.sourceSystem,
    sfd_targetsystem: input.targetSystem,
    ...(input.httpStatus !== null && { sfd_httpstatus: input.httpStatus }),
    sfd_message: input.message,
    sfd_status: OPEN,
    sfd_retrycount: 0,
  })

  let waited = 0
  for (let attempt = 1; ; attempt++) {
    let response: Response
    try {
      response = await deps.fetch(url, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'OData-MaxVersion': '4.0',
          'OData-Version': '4.0',
          // Create only. An existing row may already have been triaged.
          'If-None-Match': '*',
        },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    } catch {
      return { outcome: 'error', status: null, requestId: null }
    }
    await response.body?.cancel()

    const requestId = response.headers.get('x-ms-service-request-id')
    if (response.ok) return { outcome: 'created', requestId }
    if (response.status === 412) return { outcome: 'duplicate', requestId }
    if (response.status !== 429 && response.status !== 503) {
      return { outcome: 'error', status: response.status, requestId }
    }

    const wait = parseRetryAfter(response.headers.get('Retry-After')) ?? DEFAULT_WAIT_MS * attempt
    if (attempt === MAX_ATTEMPTS || waited + wait > MAX_TOTAL_WAIT_MS) {
      const retryAfterSeconds = Math.min(60, Math.max(1, Math.ceil(wait / 1000)))
      return { outcome: 'busy', retryAfterSeconds, status: response.status, requestId }
    }
    await deps.sleep(wait)
    waited += wait
  }
}
