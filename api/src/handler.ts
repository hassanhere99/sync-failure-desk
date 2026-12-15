import type { HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions'
import { createFailure, type ClientDeps } from './dataverseClient.js'
import { validate } from './validate.js'

export interface HandlerDeps extends Omit<ClientDeps, 'baseUrl'> {
  env: Record<string, string | undefined>
}

/** Returns the origin of DATAVERSE_URL, or throws with a message that says what to fix. */
export function readDataverseUrl(env: HandlerDeps['env']): string {
  const raw = env.DATAVERSE_URL?.trim()
  if (!raw) throw new Error('DATAVERSE_URL is not set')
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('DATAVERSE_URL is not a valid URL')
  }
  if (url.protocol !== 'https:') throw new Error('DATAVERSE_URL must start with https://')
  return url.origin
}

export function createHandler(deps: HandlerDeps) {
  return async (
    request: Pick<HttpRequest, 'json'>,
    context: Pick<InvocationContext, 'log' | 'error'>,
  ): Promise<HttpResponseInit> => {
    let baseUrl: string
    try {
      baseUrl = readDataverseUrl(deps.env)
    } catch (error) {
      context.error(`Configuration error: ${(error as Error).message}`)
      return { status: 500, jsonBody: { error: 'The service is not configured.' } }
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return { status: 400, jsonBody: { errors: [{ field: 'body', problem: 'must be valid JSON' }] } }
    }

    const checked = validate(body)
    if (!checked.ok) return { status: 400, jsonBody: { errors: checked.problems } }
    const { eventId } = checked.value

    let result
    try {
      result = await createFailure({ ...deps, baseUrl }, checked.value)
    } catch (error) {
      // Only the error name: messages from the credential chain can carry tenant or client details.
      context.error(`Could not get a Dataverse token or call Dataverse (${(error as Error).name})`)
      return { status: 502, jsonBody: { error: 'Could not log the failure.' } }
    }

    switch (result.outcome) {
      case 'created':
        context.log(`Created ${eventId}, Dataverse request ${result.requestId}`)
        return { status: 201, jsonBody: { id: eventId, duplicate: false } }
      case 'duplicate':
        context.log(`Duplicate ${eventId}, Dataverse request ${result.requestId}`)
        return { status: 200, jsonBody: { id: eventId, duplicate: true } }
      case 'busy':
        context.error(`Dataverse busy (${result.status}) for ${eventId}, request ${result.requestId}`)
        return {
          status: 503,
          headers: { 'Retry-After': String(result.retryAfterSeconds) },
          jsonBody: { error: 'Dataverse is busy. Send the same event again later.' },
        }
      case 'error':
        context.error(`Dataverse failed with ${result.status ?? 'no response'} for ${eventId}, request ${result.requestId}`)
        return { status: 502, jsonBody: { error: 'Could not log the failure.' } }
    }
  }
}
