import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiStream } from '@/shared/api/client'
import { session } from '@/shared/auth/session'
import type { TokenResponse } from '@/shared/auth/types'
import { consumeEventStream, EventStreamParser, type ServerEvent } from './event-stream'
import { notificationsApi } from './api'

const tokens: TokenResponse = {
  accessToken: 'old-access',
  refreshToken: 'refresh',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'user@example.com',
    fullName: 'User',
    phone: null,
    status: 'ACTIVE',
    roles: ['CUSTOMER'],
    permissions: [],
  },
}
const envelope = (data: unknown) => Response.json({ code: 'SUCCESS', data })
beforeEach(() => {
  localStorage.clear()
  session.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  session.clear()
})

describe('notification SSE framing and authentication', () => {
  it('parses fragmented CRLF, multiline data, heartbeats and multiple events', () => {
    const events: ServerEvent[] = []
    const parser = new EventStreamParser((event) => events.push(event))
    for (const fragment of [
      ':heartbeat\r',
      '\nevent: ready\r\ndata: {"ready":true}\r',
      '\n\r',
      '\nevent: notification.changed\ndata: first\ndata: second\n\n',
    ])
      parser.push(fragment)
    expect(events).toEqual([
      { event: 'ready', data: '{"ready":true}' },
      { event: 'notification.changed', data: 'first\nsecond' },
    ])
  })
  it('keeps UTF-8 characters intact across byte chunks', async () => {
    const bytes = new TextEncoder().encode(
      'event: notification.changed\ndata: Đặt sân thành công\n\n',
    )
    const events: ServerEvent[] = []
    await consumeEventStream(
      new ReadableStream({
        start(controller) {
          for (const byte of bytes) controller.enqueue(new Uint8Array([byte]))
          controller.close()
        },
      }),
      new AbortController().signal,
      (event) => events.push(event),
    )
    expect(events[0].data).toBe('Đặt sân thành công')
  })
  it('cancels the reader when the current user leaves', async () => {
    const cancel = vi.fn()
    const controller = new AbortController()
    const reading = consumeEventStream(new ReadableStream({ cancel }), controller.signal, () => {})
    controller.abort()
    await expect(reading).rejects.toMatchObject({ name: 'AbortError' })
    expect(cancel).toHaveBeenCalledOnce()
  })
  it('rejects unbounded event frames', () => {
    const parser = new EventStreamParser(() => {})
    expect(() => parser.push('data: ' + 'x'.repeat(70_000))).toThrow()
  })
  it('refreshes an expired bearer token and connects using an SSE Accept header without URL tokens', async () => {
    session.apply(tokens)
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh'))
        return envelope({ ...tokens, accessToken: 'fresh-access', refreshToken: 'fresh-refresh' })
      expect(new Headers(init.headers).get('Accept')).toBe('text/event-stream')
      expect(new URL(url).search).toBe('')
      return new Headers(init.headers).get('Authorization') === 'Bearer fresh-access'
        ? new Response('event: ready\ndata: {}\n\n', {
            headers: { 'Content-Type': 'text/event-stream' },
          })
        : Response.json({ code: 'TOKEN_INVALID' }, { status: 401 })
    })
    vi.stubGlobal('fetch', fetcher)
    const response = await apiStream('/notifications/stream', new AbortController().signal)
    expect(response.headers.get('Content-Type')).toBe('text/event-stream')
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(fetcher.mock.calls[0][1].credentials).toBe('omit')
    await response.body?.cancel()
  })
  it('does not accept a JSON response as an event stream', async () => {
    session.apply(tokens)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(envelope(null)))
    await expect(
      apiStream('/notifications/stream', new AbortController().signal),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
  it('uses scoped REST endpoints for one read, read-all and unread count', async () => {
    session.apply(tokens)
    const notification = {
      id: 'notice',
      type: 'BOOKING_CONFIRMED',
      title: 'Success',
      body: 'Message',
      resourceType: 'BOOKING',
      resourceId: 'booking',
      createdAt: '2030-01-01T00:00:00Z',
      readAt: '2030-01-01T00:01:00Z',
    }
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(envelope(notification))
      .mockResolvedValueOnce(envelope(null))
      .mockResolvedValueOnce(envelope({ unreadCount: 1 }))
    vi.stubGlobal('fetch', fetcher)
    await notificationsApi.read('notice/id')
    await notificationsApi.readAll()
    expect(await notificationsApi.unread()).toEqual({ unreadCount: 1 })
    expect(fetcher.mock.calls.map(([url, init]) => [new URL(url).pathname, init.method])).toEqual([
      ['/api/v1/notifications/notice%2Fid/read', 'PATCH'],
      ['/api/v1/notifications/read-all', 'PATCH'],
      ['/api/v1/notifications/unread-count', 'GET'],
    ])
  })
})
