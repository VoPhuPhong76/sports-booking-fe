import { act, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import * as apiClient from '@/shared/api/client'
import { session } from '@/shared/auth/session'
import type { TokenResponse } from '@/shared/auth/types'
import { NotificationCenter } from './notification-center'

afterEach(() => {
  session.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('resynchronizes after event hints and reconnect, then cancels the stream on logout', async () => {
  const tokens: TokenResponse = {
    accessToken: 'access',
    refreshToken: 'refresh',
    tokenType: 'Bearer',
    expiresIn: 900,
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'test@example.com',
      fullName: 'Customer',
      phone: null,
      status: 'ACTIVE',
      roles: ['CUSTOMER'],
      permissions: [],
    },
  }
  session.clear()
  session.apply(tokens)
  let count = 0
  const fetcher = vi.fn(async () =>
    Response.json({ code: 'SUCCESS', data: { unreadCount: count } }),
  )
  vi.stubGlobal('fetch', fetcher)
  const controllers: ReadableStreamDefaultController<Uint8Array>[] = []
  const cancelled = vi.fn()
  const stream = vi.spyOn(apiClient, 'apiStream').mockImplementation(
    async () =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controllers.push(controller)
          },
          cancel: cancelled,
        }),
        { headers: { 'Content-Type': 'text/event-stream' } },
      ),
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <NotificationCenter />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
  await waitFor(() => expect(controllers).toHaveLength(1))
  count = 1
  controllers[0].enqueue(
    new TextEncoder().encode('event: notification.changed\r\ndata: {"action":"CREATED"}\r\n\r\n'),
  )
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Thông báo, 1 chưa đọc' })).toBeVisible(),
  )
  expect(fetcher).toHaveBeenCalledTimes(2)
  controllers[0].close()
  await waitFor(() => expect(controllers).toHaveLength(2), { timeout: 4000 })
  count = 2
  controllers[1].enqueue(
    new TextEncoder().encode('event: ready\ndata: {}\n\nevent: notification.sync\ndata: {}\n\n'),
  )
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Thông báo, 2 chưa đọc' })).toBeVisible(),
  )
  expect(fetcher).toHaveBeenCalledTimes(3)
  act(() => session.clear())
  await waitFor(() => expect(cancelled).toHaveBeenCalledOnce())
  expect(screen.queryByRole('button', { name: /Thông báo/ })).not.toBeInTheDocument()
  expect(stream).toHaveBeenCalledTimes(2)
  view.unmount()
  client.clear()
})
