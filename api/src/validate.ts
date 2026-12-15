export interface FailureInput {
  eventId: string
  recordRef: string
  sourceSystem: string
  targetSystem: string
  httpStatus: number | null
  message: string
}

export interface Problem {
  field: string
  problem: string
}

export type Validated = { ok: true; value: FailureInput } | { ok: false; problems: Problem[] }

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function text(body: Record<string, unknown>, field: string, max: number, problems: Problem[]): string {
  const raw = body[field]
  if (raw === undefined || raw === null) {
    problems.push({ field, problem: 'is required' })
    return ''
  }
  if (typeof raw !== 'string') {
    problems.push({ field, problem: 'must be a string' })
    return ''
  }
  const value = raw.trim()
  if (value.length < 1 || value.length > max) {
    problems.push({ field, problem: `must be 1 to ${max} characters after trimming` })
  }
  return value
}

/** Problems never repeat the submitted value, so a message cannot end up in a log or a response. */
export function validate(body: unknown): Validated {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, problems: [{ field: 'body', problem: 'must be a JSON object' }] }
  }
  const fields = body as Record<string, unknown>
  const problems: Problem[] = []

  let eventId = ''
  if (typeof fields.eventId !== 'string' || !GUID.test(fields.eventId)) {
    problems.push({ field: 'eventId', problem: 'must be a GUID such as 3f2504e0-4f89-11d3-9a0c-0305e82c3301' })
  } else {
    eventId = fields.eventId.toLowerCase()
  }

  const recordRef = text(fields, 'recordRef', 100, problems)
  const sourceSystem = text(fields, 'sourceSystem', 100, problems)
  const targetSystem = text(fields, 'targetSystem', 100, problems)

  let httpStatus: number | null = null
  const status = fields.httpStatus
  if (status !== undefined && status !== null) {
    if (typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599) {
      httpStatus = status
    } else {
      problems.push({ field: 'httpStatus', problem: 'must be an integer from 100 to 599, or null' })
    }
  }

  const message = text(fields, 'message', 2000, problems)

  if (problems.length > 0) return { ok: false, problems }
  return { ok: true, value: { eventId, recordRef, sourceSystem, targetSystem, httpStatus, message } }
}
