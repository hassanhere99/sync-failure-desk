import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHandler, type HandlerDeps } from './handler.js'

const EVENT_ID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301'
const URL_BASE = 'https://org.crm.dynamics.com'
const body = {
  eventId: EVENT_ID,
  recordRef: 'SHIFT-1042',
  sourceSystem: 'Rota',
  targetSystem: 'Payroll',
  httpStatus: 422,
  message: 'Employee id not found',
}

function setup(responses: Response[], env: HandlerDeps['env'] = { DATAVERSE_URL: `${URL_BASE}/` }) {
  const queue = [...responses]
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => queue.shift() ?? new Response(null, { status: 204 }))
  const getToken = vi.fn(async (_scope: string) => 'TOKEN-123')
  const sleep = vi.fn(async (_ms: number) => {})
  const context = { log: vi.fn(), error: vi.fn() }
  const handler = createHandler({ env, fetch, getToken, sleep })
  const call = (json: () => Promise<unknown> = async () => body) => handler({ json }, context)
  return { fetch, getToken, sleep, context, call }
}

const logged = (context: { log: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> }) =>
  JSON.stringify([context.log.mock.calls, context.error.mock.calls])

afterEach(() => vi.useRealTimers())

describe('handler', () => {
  it('returns 400 with every problem for a bad body and does not call Dataverse', async () => {
    const t = setup([])
    const res = await t.call(async () => ({ ...body, eventId: 'x', message: '' }))
    expect(res.status).toBe(400)
    expect(res.jsonBody.errors.map((e: { field: string }) => e.field)).toEqual(['eventId', 'message'])
    expect(t.fetch).not.toHaveBeenCalled()
  })

  it('returns 400 for malformed JSON and for a non-object body', async () => {
    const t = setup([])
    const malformed = await t.call(async () => {
      throw new SyntaxError('Unexpected token')
    })
    expect(malformed.status).toBe(400)
    const array = await t.call(async () => [body])
    expect(array.status).toBe(400)
    expect(array.jsonBody.errors).toEqual([{ field: 'body', problem: 'must be a JSON object' }])
  })

  it('creates a row with a conditional PATCH and returns 201', async () => {
    const t = setup([new Response(null, { status: 204, headers: { 'x-ms-service-request-id': 'req-1' } })])
    const res = await t.call()
    expect(res).toEqual({ status: 201, jsonBody: { id: EVENT_ID, duplicate: false } })

    expect(t.getToken).toHaveBeenCalledWith(`${URL_BASE}/.default`)
    const [url, init] = t.fetch.mock.calls[0]!
    expect(url).toBe(`${URL_BASE}/api/data/v9.2/sfd_syncfailures(${EVENT_ID})`)
    expect(init.method).toBe('PATCH')
    const headers = init.headers as Record<string, string>
    expect(headers['If-None-Match']).toBe('*')
    expect(headers.Authorization).toBe('Bearer TOKEN-123')
    expect(JSON.parse(init.body as string)).toEqual({
      sfd_recordref: 'SHIFT-1042',
      sfd_sourcesystem: 'Rota',
      sfd_targetsystem: 'Payroll',
      sfd_httpstatus: 422,
      sfd_message: 'Employee id not found',
      sfd_status: 100000000,
      sfd_retrycount: 0,
    })
    expect(logged(t.context)).toContain('req-1')
  })

  it('leaves out sfd_httpstatus when there is none', async () => {
    const t = setup([])
    await t.call(async () => ({ ...body, httpStatus: null }))
    expect(JSON.parse(t.fetch.mock.calls[0]![1].body as string)).not.toHaveProperty('sfd_httpstatus')
  })

  it('returns 200 with duplicate: true when Dataverse answers 412', async () => {
    const t = setup([new Response(null, { status: 412 })])
    const res = await t.call()
    expect(res).toEqual({ status: 200, jsonBody: { id: EVENT_ID, duplicate: true } })
    expect(t.fetch).toHaveBeenCalledTimes(1)
  })

  it('retries after 429 and 503, waiting as Retry-After says, then succeeds', async () => {
    const t = setup([
      new Response(null, { status: 429, headers: { 'Retry-After': '2' } }),
      new Response(null, { status: 503, headers: { 'Retry-After': '3' } }),
      new Response(null, { status: 204 }),
    ])
    const res = await t.call()
    expect(res.status).toBe(201)
    expect(t.fetch).toHaveBeenCalledTimes(3)
    expect(t.sleep.mock.calls).toEqual([[2000], [3000]])
    expect(t.getToken).toHaveBeenCalledTimes(1)
  })

  it('reads Retry-After given as an HTTP date', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const t = setup([
      new Response(null, { status: 429, headers: { 'Retry-After': 'Thu, 01 Jan 2026 00:00:05 GMT' } }),
      new Response(null, { status: 204 }),
    ])
    expect((await t.call()).status).toBe(201)
    expect(t.sleep).toHaveBeenCalledWith(5000)
  })

  it('returns 503 with Retry-After once three attempts are used', async () => {
    const t = setup([
      new Response(null, { status: 429, headers: { 'Retry-After': '1' } }),
      new Response(null, { status: 429, headers: { 'Retry-After': '1' } }),
      new Response(null, { status: 429, headers: { 'Retry-After': '7' } }),
    ])
    const res = await t.call()
    expect(res.status).toBe(503)
    expect(res.headers).toEqual({ 'Retry-After': '7' })
    expect(t.fetch).toHaveBeenCalledTimes(3)
    expect(t.sleep).toHaveBeenCalledTimes(2)
  })

  it('gives up without sleeping when Retry-After is longer than the wait budget', async () => {
    const t = setup([new Response(null, { status: 503, headers: { 'Retry-After': '3600' } })])
    const res = await t.call()
    expect(res.status).toBe(503)
    expect(res.headers).toEqual({ 'Retry-After': '60' })
    expect(t.sleep).not.toHaveBeenCalled()
    expect(t.fetch).toHaveBeenCalledTimes(1)
  })

  it('returns a generic 502 and leaks nothing from a Dataverse error', async () => {
    const t = setup([
      new Response('{"error":{"message":"Principal user SECRET-OID lacks prvCreatesfd_syncfailure"}}', {
        status: 403,
        headers: { 'x-ms-service-request-id': 'req-9' },
      }),
    ])
    const res = await t.call()
    expect(res.status).toBe(502)
    expect(JSON.stringify(res)).not.toMatch(/SECRET|prv|Principal/)
    const log = logged(t.context)
    expect(log).toContain('403')
    expect(log).toContain('req-9')
    expect(log).not.toMatch(/SECRET|TOKEN-123|Employee id not found/)
    expect(t.fetch).toHaveBeenCalledTimes(1)
  })

  it('returns 502 when fetch fails or the token cannot be obtained', async () => {
    const down = setup([])
    down.fetch.mockRejectedValueOnce(new TypeError('fetch failed'))
    expect((await down.call()).status).toBe(502)

    const noToken = setup([])
    noToken.getToken.mockRejectedValueOnce(new Error('tenant 1234 secret'))
    const res = await noToken.call()
    expect(res.status).toBe(502)
    expect(logged(noToken.context)).not.toContain('1234')
  })

  it.each([
    ['missing', {}, /not set/],
    ['blank', { DATAVERSE_URL: '  ' }, /not set/],
    ['http', { DATAVERSE_URL: 'http://org.crm.dynamics.com' }, /https/],
    ['not a URL', { DATAVERSE_URL: 'org.crm.dynamics.com' }, /valid URL/],
  ])('fails clearly when DATAVERSE_URL is %s', async (_name, env, pattern) => {
    const t = setup([], env)
    const res = await t.call()
    expect(res.status).toBe(500)
    expect(res.jsonBody.error).toBe('The service is not configured.')
    expect(t.context.error.mock.calls[0]![0]).toMatch(pattern)
    expect(t.fetch).not.toHaveBeenCalled()
  })
})
