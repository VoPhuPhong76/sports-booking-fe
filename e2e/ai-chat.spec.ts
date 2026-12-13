import { expect, test } from '@playwright/test'
import { setupIdentity, signIn, envelope } from './identity-fixture.js'

const conversationId = 'a1000000-0000-4000-8000-000000000001'
const runId = 'a1000000-0000-4000-8000-000000000002'
const actionId = 'a1000000-0000-4000-8000-000000000003'
const courtId = 'a1000000-0000-4000-8000-000000000004'
const bookingId = 'a1000000-0000-4000-8000-000000000005'
const pageData = (items: unknown[]) => ({
  items,
  pagination: {
    page: 0,
    size: 20,
    totalElements: items.length,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
  },
})

test('chat streams, reloads history and confirms a stored proposal on desktop and mobile', async ({
  page,
}) => {
  await setupIdentity(page, { role: 'CUSTOMER' })
  const date = new Date().toISOString()
  const proposal = {
    actionId,
    type: 'CREATE_BOOKING',
    status: 'PENDING_CONFIRMATION',
    createdAt: date,
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
    data: {
      courtId,
      courtName: 'Sân cầu lông An Phú',
      bookingId: null,
      bookingCode: null,
      slots: [
        { courtId, date: '2026-12-15', startTime: '18:00:00', endTime: '19:00:00', amount: 150000 },
      ],
      totalAmount: 150000,
      currency: 'VND',
      bookingStatus: null,
      paymentMethod: null,
      checkoutMode: null,
      cancellationReason: null,
      notice: 'Giữ chỗ chưa phải xác nhận đã thanh toán.',
    },
  }
  let run: Record<string, unknown> | null = null
  let receipt: Record<string, unknown> | null = null
  const transcript: unknown[] = []
  let confirmations = 0
  let posts = 0
  await page.route('**/api/v1/ai/**', async (route) => {
    const request = route.request()
    expect(request.headers()['authorization']).toBeTruthy()
    const path = new URL(request.url()).pathname.replace('/api/v1/ai', '')
    if (path === '/chat/stream') {
      posts++
      expect(request.method()).toBe('POST')
      expect(request.headers()['accept']).toBe('text/event-stream')
      const input = request.postDataJSON()
      run = {
        conversationId,
        runId,
        clientMessageId: input.clientMessageId,
        status: 'COMPLETED',
        message:
          'Mình đã tìm được khung giờ phù hợp. Bạn xem thông tin sân và xác nhận đề xuất bên dưới nhé.',
        actions: [proposal],
        errorCode: null,
      }
      transcript.push(
        {
          id: courtId,
          runId,
          sequenceNumber: 1,
          role: 'USER',
          content: input.message,
          createdAt: date,
        },
        {
          id: bookingId,
          runId,
          sequenceNumber: 4,
          role: 'ASSISTANT',
          content: run.message,
          createdAt: date,
        },
      )
      const event = (type: string, data: unknown) =>
        `event: ${type}\r\ndata: ${JSON.stringify({ type, conversationId, runId, data })}\r\n\r\n`
      return route.fulfill({
        contentType: 'text/event-stream',
        body:
          event('run.started', { clientMessageId: input.clientMessageId }) +
          event('tool.requested', { toolCallId: 'one', toolName: 'searchCourts' }) +
          event('tool.completed', { toolCallId: 'one', toolName: 'searchCourts' }) +
          event('run.completed', run),
      })
    }
    let data: unknown
    if (path === '/conversations')
      data = pageData(
        run
          ? [{ id: conversationId, createdAt: date, updatedAt: date, lastMessageSequence: 4 }]
          : [],
      )
    else if (path === '/conversations/' + conversationId)
      data = { id: conversationId, createdAt: date, updatedAt: date, lastMessageSequence: 4 }
    else if (path.endsWith('/messages')) data = pageData([...transcript].reverse())
    else if (path === '/runs/' + runId) data = run
    else if (path.startsWith('/actions/')) {
      if (path.endsWith('/confirm')) {
        confirmations++
        expect(request.method()).toBe('POST')
        expect(request.postData()).toBeNull()
        proposal.status = 'EXECUTED'
        receipt = {
          bookingId,
          bookingCode: 'SV-001',
          status: 'HELD',
          totalAmount: 150000,
          currency: 'VND',
          holdExpiresAt: new Date(Date.now() + 300000).toISOString(),
        }
      }
      data = {
        action: proposal,
        result: receipt,
        resolvedAt: receipt ? date : null,
        errorCode: null,
      }
    } else throw new Error('Unexpected AI route ' + path)
    return route.fulfill({ json: envelope(data) })
  })
  await signIn(page)
  await page.getByRole('button', { name: 'Mở trợ lý Sân Việt' }).click()
  await expect(page.getByRole('heading', { name: /Hôm nay bạn/ })).toBeVisible()
  await page
    .getByRole('textbox', { name: 'Tin nhắn cho trợ lý' })
    .fill('Tìm giúp tôi sân cầu lông tối ngày 15/12, từ 18h đến 19h.')
  await page.getByRole('textbox', { name: 'Tin nhắn cho trợ lý' }).press('Enter')
  await expect(page.getByText('Sân cầu lông An Phú')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Xem và xác nhận' })).toBeEnabled()
  await page.screenshot({ path: 'test-results/ai-chat-desktop.png' })
  expect(posts).toBe(1)
  await page.setViewportSize({ width: 390, height: 844 })
  const panel = page.getByRole('dialog')
  const box = await panel.boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(390)
  const action = page.getByRole('region', { name: 'Đề xuất đặt sân' })
  await action.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/ai-chat-mobile.png' })
  await action.getByRole('button', { name: 'Xem và xác nhận' }).click()
  expect(confirmations).toBe(0)
  await action.getByRole('button', { name: 'Xác nhận thực hiện' }).click()
  await expect(action.getByText('Đã giữ chỗ, đang chờ thanh toán.')).toBeVisible()
  expect(confirmations).toBe(1)
  await page.reload()
  await page.getByRole('button', { name: 'Mở trợ lý Sân Việt' }).click()
  await page.getByRole('button', { name: 'Lịch sử hội thoại' }).click()
  await page.getByRole('button', { name: /Hội thoại \d/ }).click()
  await expect(page.getByText('SV-001')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Xem và xác nhận' })).toHaveCount(0)
  expect(posts).toBe(1)
  expect(confirmations).toBe(1)
})
