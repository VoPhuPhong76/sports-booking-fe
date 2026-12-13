import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { session } from '@/shared/auth/session'
import { ApiError } from '@/shared/api/errors'
import { ChatWidget } from './chat-widget'
import { ActionCard } from './action-card'
import * as api from './api'
import { readPending, writePending } from './pending-request'
import {
  completed,
  conversationId,
  decision,
  emptyPage,
  proposal,
  request,
  runId,
  running,
  tokens,
  userId,
} from './test-fixtures'
import type { ChatRun } from './schemas'

const clients: QueryClient[] = []
function mount(children = <ChatWidget />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  clients.push(client)
  return render(<QueryClientProvider client={client}>{children}</QueryClientProvider>)
}
beforeEach(() => {
  session.clear()
  sessionStorage.clear()
  session.apply(tokens)
  vi.spyOn(api.aiApi, 'conversations').mockResolvedValue(emptyPage)
  vi.spyOn(api.aiApi, 'messages').mockResolvedValue(emptyPage)
  vi.spyOn(api.aiApi, 'conversation').mockResolvedValue({
    id: conversationId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lastMessageSequence: 2,
  })
  vi.spyOn(api.aiApi, 'run').mockResolvedValue(completed)
  vi.spyOn(api.aiApi, 'action').mockResolvedValue(decision)
})
afterEach(() => {
  session.clear()
  sessionStorage.clear()
  clients.forEach((client) => client.clear())
  clients.length = 0
  vi.restoreAllMocks()
})

it('shows a sign-in gate without calling any private AI endpoints for anonymous users', async () => {
  session.clear()
  const user = userEvent.setup()
  mount()
  await user.click(screen.getByRole('button', { name: 'Mở trợ lý Sân Việt' }))
  expect(screen.getByRole('link', { name: /Đăng nhập để trò chuyện/ })).toHaveAttribute(
    'href',
    '/login',
  )
  expect(api.aiApi.conversations).not.toHaveBeenCalled()
})

it('is lazy, supports suggestions, prevents blank/overlong messages and returns focus on Escape', async () => {
  const user = userEvent.setup()
  mount()
  expect(api.aiApi.conversations).not.toHaveBeenCalled()
  const launcher = screen.getByRole('button', { name: 'Mở trợ lý Sân Việt' })
  await user.click(launcher)
  expect(screen.getByRole('dialog')).toHaveFocus()
  expect(screen.getByRole('button', { name: 'Gửi tin nhắn' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Tìm sân phù hợp' }))
  expect(screen.getByRole('textbox')).toHaveValue('Giúp tôi tìm sân thể thao phù hợp.')
  expect(screen.getByRole('textbox')).toHaveFocus()
  await user.clear(screen.getByRole('textbox'))
  await user.paste('x'.repeat(20001))
  expect(screen.getByRole('button', { name: 'Gửi tin nhắn' })).toBeDisabled()
  expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(launcher).toHaveFocus()
})

it('keeps progress running across minimize and displays the committed reply once', async () => {
  let finish!: (run: ChatRun) => void
  vi.spyOn(api, 'sendChat').mockImplementation(async (_user, input, _signal, event) => {
    event({
      type: 'run.started',
      conversationId,
      runId,
      data: { clientMessageId: input.clientMessageId },
    })
    event({ type: 'tool.requested', conversationId, runId, data: { toolName: 'searchCourts' } })
    return new Promise((resolve) => {
      finish = resolve
    })
  })
  const user = userEvent.setup()
  mount()
  await user.click(screen.getByRole('button', { name: 'Mở trợ lý Sân Việt' }))
  await user.type(screen.getByRole('textbox'), 'Tìm sân{Enter}')
  expect(await screen.findByText('Đang chạy')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Thu gọn chatbot' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  const call = vi.mocked(api.sendChat).mock.calls[0]
  expect(call[2].aborted).toBe(false)
  await act(async () => finish({ ...completed, clientMessageId: call[1].clientMessageId }))
  await user.click(screen.getByRole('button', { name: 'Mở trợ lý Sân Việt' }))
  expect(await screen.findByText(completed.message!)).toBeVisible()
  expect(screen.getAllByText(completed.message!)).toHaveLength(1)
  expect(screen.getByRole('textbox')).toBeEnabled()
})

it('stops waiting and retries the same client UUID and text rather than creating another input', async () => {
  vi.spyOn(api.aiApi, 'run').mockResolvedValue(running)
  const sender = vi
    .spyOn(api, 'sendChat')
    .mockImplementation(
      async (_user, _request, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
        ),
    )
  const user = userEvent.setup()
  mount()
  await user.click(screen.getByRole('button', { name: 'Mở trợ lý Sân Việt' }))
  await user.type(screen.getByRole('textbox'), 'Tìm sân tối nay{Enter}')
  const original = sender.mock.calls[0][1]
  await user.click(screen.getByRole('button', { name: 'Dừng chờ phản hồi' }))
  expect(sender.mock.calls[0][2].aborted).toBe(true)
  expect(screen.getByRole('textbox')).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Kiểm tra / thử lại yêu cầu' }))
  expect(sender).toHaveBeenCalledTimes(2)
  expect(sender.mock.calls[1][1]).toEqual(original)
})

it('restores an unknown initial request after reload and clears it on logout', async () => {
  const owner = userId + ':' + session.getSessionId()
  writePending(owner, request)
  const user = userEvent.setup()
  mount()
  await user.click(screen.getByRole('button', { name: 'Mở trợ lý Sân Việt' }))
  expect(screen.getByText(request.message)).toBeVisible()
  expect(screen.getByRole('button', { name: 'Kiểm tra / thử lại yêu cầu' })).toBeVisible()
  act(() => session.clear())
  await waitFor(() => expect(readPending(owner)).toBeNull())
  expect(screen.queryByText(request.message)).not.toBeInTheDocument()
})

it('unlocks after a rejected pre-stream daily limit and shows a Vietnamese error', async () => {
  vi.spyOn(api, 'sendChat').mockRejectedValue(
    new ApiError(429, 'AI_CHAT_DAILY_LIMIT_EXCEEDED', 'limit'),
  )
  const user = userEvent.setup()
  mount()
  await user.click(screen.getByRole('button', { name: 'Mở trợ lý Sân Việt' }))
  await user.type(screen.getByRole('textbox'), 'Tìm sân{Enter}')
  expect(await screen.findByText(/Bạn đã đạt giới hạn 20 tin nhắn/)).toBeVisible()
  expect(screen.getByRole('textbox')).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Hội thoại mới' })).toBeEnabled()
})

it('orders descending transcript pages, recovers action cards from runs and paginates older messages', async () => {
  const date = new Date().toISOString()
  vi.spyOn(api.aiApi, 'conversations').mockResolvedValue({
    ...emptyPage,
    items: [{ id: conversationId, createdAt: date, updatedAt: date, lastMessageSequence: 5 }],
  })
  vi.spyOn(api.aiApi, 'messages').mockImplementation(async (_user, _id, page) => ({
    items:
      page === 0
        ? [
            {
              id: userId,
              runId,
              sequenceNumber: 5,
              role: 'ASSISTANT',
              content: 'Phản hồi mới',
              createdAt: date,
            },
          ]
        : [
            {
              id: runId,
              runId,
              sequenceNumber: 1,
              role: 'USER',
              content: 'Tin nhắn trước',
              createdAt: date,
            },
          ],
    pagination: {
      ...emptyPage.pagination,
      page,
      totalElements: 2,
      totalPages: 2,
      hasNext: page === 0,
      hasPrevious: page > 0,
    },
  }))
  vi.spyOn(api.aiApi, 'run').mockResolvedValue({
    ...completed,
    message: 'Phản hồi mới',
    actions: [proposal],
  })
  const user = userEvent.setup()
  mount()
  await user.click(screen.getByRole('button', { name: 'Mở trợ lý Sân Việt' }))
  await user.click(screen.getByRole('button', { name: 'Lịch sử hội thoại' }))
  await user.click(await screen.findByRole('button', { name: /Hội thoại \d/ }))
  await screen.findByText('Phản hồi mới')
  expect(await screen.findByRole('region', { name: 'Đề xuất đặt sân' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Tải tin nhắn trước' }))
  await screen.findByText('Tin nhắn trước')
  expect(
    within(screen.getByRole('log'))
      .getAllByText(/Tin nhắn trước|Phản hồi mới/)
      .map((element) => element.textContent),
  ).toEqual(['Tin nhắn trước', 'Phản hồi mới'])
})

it('requires reviewing the original proposal before confirmation and shows an executed hold receipt', async () => {
  const decide = vi.spyOn(api.aiApi, 'decide').mockResolvedValue({
    ...decision,
    action: { ...proposal, status: 'EXECUTED' },
    resolvedAt: new Date().toISOString(),
    result: { bookingId: conversationId, bookingCode: 'SV001', status: 'HELD' },
  })
  const user = userEvent.setup()
  mount(<ActionCard proposal={proposal} user={userId} customer />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Xem và xác nhận' })).toBeEnabled())
  await user.click(screen.getByRole('button', { name: 'Xem và xác nhận' }))
  expect(decide).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Xác nhận thực hiện' }))
  expect(decide).toHaveBeenCalledWith(userId, proposal.actionId, 'confirm', expect.any(AbortSignal))
  expect(await screen.findByText('Đã giữ chỗ, đang chờ thanh toán.')).toBeVisible()
  expect(screen.getByRole('link', { name: /Xem lượt đặt/ })).toHaveAttribute(
    'href',
    '/bookings/' + conversationId,
  )
  expect(screen.queryByRole('button', { name: 'Xem và xác nhận' })).not.toBeInTheDocument()
})

it.each(['EXPIRED', 'STALE', 'FAILED', 'REJECTED'] as const)(
  'renders HTTP-200 terminal action %s without offering confirmation',
  async (status) => {
    vi.spyOn(api.aiApi, 'action').mockResolvedValue({
      ...decision,
      action: { ...proposal, status },
    })
    mount(<ActionCard proposal={proposal} user={userId} customer />)
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Xem và xác nhận' })).not.toBeInTheDocument(),
    )
  },
)

it('reconciles a lost confirm response and never submits the opposite decision', async () => {
  vi.spyOn(api.aiApi, 'action')
    .mockResolvedValueOnce(decision)
    .mockResolvedValue({
      ...decision,
      action: { ...proposal, status: 'EXECUTED' },
      result: { bookingId: conversationId, bookingCode: 'SV001', status: 'HELD' },
    })
  const decide = vi.spyOn(api.aiApi, 'decide').mockRejectedValue(new TypeError('network'))
  const user = userEvent.setup()
  mount(<ActionCard proposal={proposal} user={userId} customer />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Xem và xác nhận' })).toBeEnabled())
  await user.click(screen.getByRole('button', { name: 'Xem và xác nhận' }))
  await user.click(screen.getByRole('button', { name: 'Xác nhận thực hiện' }))
  expect(await screen.findByText('Đã thực hiện')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Từ chối' })).not.toBeInTheDocument()
  expect(decide).toHaveBeenCalledOnce()
})

it('blocks locally expired proposals and non-customer decisions', async () => {
  mount(
    <ActionCard
      proposal={{ ...proposal, expiresAt: '2020-01-01T00:00:00Z' }}
      user={userId}
      customer={false}
    />,
  )
  expect(screen.getByText('Đã hết hạn')).toBeVisible()
  expect(screen.queryByRole('button', { name: /xác nhận/i })).not.toBeInTheDocument()
  expect(api.aiApi.action).not.toHaveBeenCalled()
})

it('rejects a proposal and shows the server decision', async () => {
  vi.spyOn(api.aiApi, 'decide').mockResolvedValue({
    ...decision,
    action: { ...proposal, status: 'REJECTED' },
  })
  const user = userEvent.setup()
  mount(<ActionCard proposal={proposal} user={userId} customer />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Từ chối' })).toBeEnabled())
  await user.click(screen.getByRole('button', { name: 'Từ chối' }))
  expect(await screen.findByText('Đã từ chối')).toBeVisible()
})
