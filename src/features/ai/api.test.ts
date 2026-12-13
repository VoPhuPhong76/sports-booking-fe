import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { session } from '@/shared/auth/session'
import { aiApi, sendChat } from './api'
import { readPending, writePending } from './pending-request'
import {
  clientMessageId,
  completed,
  conversationId,
  envelope,
  frame,
  proposal,
  request,
  runId,
  running,
  stream,
  tokens,
  userId,
} from './test-fixtures'

beforeEach(() => {
  session.clear()
  session.apply(tokens)
})
afterEach(() => {
  session.clear()
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('sends authenticated JSON POST and parses Vietnamese UTF-8 across byte boundaries, comments and CRLF frames', async () => {
  const fetcher = vi.fn(async () =>
    stream(
      ': heartbeat\r\n\r\n' +
        frame('run.started', { clientMessageId }, '\r\n') +
        frame('tool.requested', { toolCallId: 'one', toolName: 'searchCourts' }, '\r\n') +
        frame('tool.completed', { toolCallId: 'one', toolName: 'searchCourts' }) +
        frame('run.completed', completed),
    ),
  )
  vi.stubGlobal('fetch', fetcher)
  const event = vi.fn()
  expect(await sendChat(userId, request, new AbortController().signal, event)).toEqual(completed)
  expect(event.mock.calls.map(([value]) => value.type)).toEqual([
    'run.started',
    'tool.requested',
    'tool.completed',
    'run.completed',
  ])
  expect(fetcher).toHaveBeenCalledOnce()
  const init = fetcher.mock.calls[0] as unknown as [string, RequestInit]
  expect(init[0]).toContain('/ai/chat/stream')
  expect(init[1].method).toBe('POST')
  expect(init[1].credentials).toBe('omit')
  expect(new Headers(init[1].headers).get('Authorization')).toBe('Bearer test-access')
  expect(new Headers(init[1].headers).get('Accept')).toBe('text/event-stream')
  expect(JSON.parse(init[1].body as string)).toEqual(request)
})

it.each(['FAILED', 'CANCELLED'] as const)(
  'returns terminal %s even with HTTP 200 and retains proposals',
  async (status) => {
    const result = {
      ...completed,
      status,
      message: null,
      actions: [proposal],
      errorCode: 'AI_CHAT_FAILED',
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        stream(frame(status === 'FAILED' ? 'run.failed' : 'run.cancelled', result)),
      ),
    )
    expect(await sendChat(userId, request, new AbortController().signal, vi.fn())).toEqual(result)
  },
)

it('recovers EOF after run.started by reading that run without another POST', async () => {
  const fetcher = vi.fn(async (url: string) =>
    url.includes('/chat/stream')
      ? stream(frame('run.started', { clientMessageId }))
      : envelope(completed),
  )
  vi.stubGlobal('fetch', fetcher)
  expect(await sendChat(userId, request, new AbortController().signal, vi.fn())).toEqual(completed)
  expect(fetcher.mock.calls.map(([url]) => url.split('/ai')[1])).toEqual([
    '/chat/stream',
    '/runs/' + runId,
  ])
})

it('uses REST with the same exact request when the first event was lost', async () => {
  const fetcher = vi.fn(async (url: string) =>
    url.includes('/chat/stream') ? stream('') : envelope(completed),
  )
  vi.stubGlobal('fetch', fetcher)
  await sendChat(userId, request, new AbortController().signal, vi.fn())
  expect(fetcher).toHaveBeenCalledTimes(2)
  const call = fetcher.mock.calls[1] as unknown as [string, RequestInit]
  expect(call[0]).toMatch(/\/ai\/chat$/)
  expect(JSON.parse(call[1].body as string)).toEqual(request)
})

it('polls a running snapshot until terminal rather than treating EOF as completion', async () => {
  vi.useFakeTimers()
  let reads = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/chat/stream')
        ? stream(frame('run.snapshot', running))
        : envelope(++reads === 1 ? running : completed),
    ),
  )
  const promise = sendChat(userId, request, new AbortController().signal, vi.fn())
  await vi.advanceTimersByTimeAsync(2100)
  expect(await promise).toEqual(completed)
  expect(reads).toBe(2)
})

it('recovers stream.error through the owned run', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/chat/stream')
        ? stream(frame('stream.error', { code: 'AI_CHAT_STREAM_UNAVAILABLE' }))
        : envelope(completed),
    ),
  )
  expect(await sendChat(userId, request, new AbortController().signal, vi.fn())).toEqual(completed)
})

it.each([
  [400, 'AI_CHAT_INVALID_REQUEST'],
  [403, 'ACCESS_DENIED'],
  [409, 'AI_CHAT_BUSY'],
  [429, 'AI_CHAT_DAILY_LIMIT_EXCEEDED'],
  [429, 'AI_CHAT_STREAM_LIMIT'],
])('does not replay admission errors %s / %s', async (status, code) => {
  const fetcher = vi.fn(async () =>
    Response.json({ code, message: 'error' }, { status: Number(status) }),
  )
  vi.stubGlobal('fetch', fetcher)
  await expect(
    sendChat(userId, request, new AbortController().signal, vi.fn()),
  ).rejects.toMatchObject({ code })
  expect(fetcher).toHaveBeenCalledOnce()
})

it('recovers malformed frames through REST rather than showing unvalidated output', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/chat/stream')
        ? stream('event: run.completed\ndata: invalid\n\n')
        : envelope(completed),
    ),
  )
  expect(await sendChat(userId, request, new AbortController().signal, vi.fn())).toEqual(completed)
})

it('accepts large final replies exceeding the notification parser limit and many frames in one chunk', async () => {
  const result = { ...completed, message: 'Sân Việt '.repeat(10000) }
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => stream(frame('run.completed', result), 200_000)),
  )
  expect(await sendChat(userId, request, new AbortController().signal, vi.fn())).toEqual(result)
})

it('stops consuming immediately on a committed result even if the connection stays open', async () => {
  const cancel = vi.fn()
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode(frame('run.completed', completed)))
            },
            cancel,
          }),
          { headers: { 'Content-Type': 'text/event-stream' } },
        ),
    ),
  )
  expect(await sendChat(userId, request, new AbortController().signal, vi.fn())).toEqual(completed)
  expect(cancel).toHaveBeenCalledOnce()
})

it('aborts reading and never automatically resends after the user stops', async () => {
  const cancel = vi.fn()
  const fetcher = vi.fn(
    async () =>
      new Response(new ReadableStream({ start() {}, cancel }), {
        headers: { 'Content-Type': 'text/event-stream' },
      }),
  )
  vi.stubGlobal('fetch', fetcher)
  const controller = new AbortController()
  const promise = sendChat(userId, request, controller.signal, vi.fn())
  const rejected = expect(promise).rejects.toMatchObject({ name: 'AbortError' })
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
  controller.abort()
  await rejected
  expect(fetcher).toHaveBeenCalledOnce()
})

it('refreshes a 401 once while preserving the stream POST body and request identity', async () => {
  let calls = 0
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith('/auth/refresh'))
      return envelope({ ...tokens, accessToken: 'renewed', refreshToken: 'rotated' })
    return ++calls === 1
      ? Response.json({ code: 'TOKEN_INVALID' }, { status: 401 })
      : stream(frame('run.completed', completed))
  })
  vi.stubGlobal('fetch', fetcher)
  await sendChat(userId, request, new AbortController().signal, vi.fn())
  expect(fetcher).toHaveBeenCalledTimes(3)
  const init = fetcher.mock.calls[2] as unknown as [string, RequestInit]
  expect(new Headers(init[1].headers).get('Authorization')).toBe('Bearer renewed')
  expect(JSON.parse(init[1].body as string)).toEqual(request)
})

it('rejects mismatched run results instead of rendering another request', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/chat/stream')
        ? stream(frame('run.started', { clientMessageId }))
        : envelope({ ...completed, clientMessageId: userId }),
    ),
  )
  await expect(
    sendChat(userId, request, new AbortController().signal, vi.fn()),
  ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

it('sends action decisions with no JSON body or client-selected financial values', async () => {
  const fetcher = vi.fn(async () =>
    envelope({ action: proposal, resolvedAt: null, result: null, errorCode: null }),
  )
  vi.stubGlobal('fetch', fetcher)
  await aiApi.decide(userId, proposal.actionId, 'confirm')
  const call = fetcher.mock.calls[0] as unknown as [string, RequestInit]
  expect(call[0]).toContain(`/ai/actions/${proposal.actionId}/confirm`)
  expect(call[1].body).toBeUndefined()
  expect(new Headers(call[1].headers).has('Idempotency-Key')).toBe(false)
})

it('keeps pending retry identity scoped to a session across reloads', () => {
  writePending('owner-one', { ...request, conversationId, runId })
  expect(readPending('owner-one')).toEqual({ ...request, conversationId, runId })
  expect(readPending('owner-two')).toBeNull()
  writePending('owner-one', null)
  expect(readPending('owner-one')).toBeNull()
})

it('handles CR-only event delimiters split at EOF', async () => {
  const fetcher = vi.fn(async () => stream(frame('run.completed', completed, '\r')))
  vi.stubGlobal('fetch', fetcher)
  expect(await sendChat(userId, request, new AbortController().signal, vi.fn())).toEqual(completed)
  expect(fetcher).toHaveBeenCalledOnce()
})

it('bounds polling for a run left running by a backend restart', async () => {
  vi.useFakeTimers()
  const fetcher = vi.fn(async () => envelope(running))
  vi.stubGlobal('fetch', fetcher)
  const promise = sendChat(userId, request, new AbortController().signal, vi.fn(), runId)
  const rejected = expect(promise).rejects.toMatchObject({ code: 'AI_RESULT_PENDING' })
  await vi.advanceTimersByTimeAsync(180_001)
  await rejected
  expect(fetcher).toHaveBeenCalledTimes(90)
  expect(
    fetcher.mock.calls.every((call) => (call as unknown as string[])[0].endsWith('/runs/' + runId)),
  ).toBe(true)
})
