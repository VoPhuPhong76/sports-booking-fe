import type { Action, ActionDecision, ChatRun } from './schemas'
export const userId = '11111111-1111-4111-8111-111111111111'
export const conversationId = '22222222-2222-4222-8222-222222222222'
export const runId = '33333333-3333-4333-8333-333333333333'
export const clientMessageId = '44444444-4444-4444-8444-444444444444'
export const request = {
  conversationId: null,
  clientMessageId,
  message: 'Tìm sân cầu lông tối nay',
}
export const tokens = {
  accessToken: 'test-access',
  refreshToken: 'test-refresh',
  tokenType: 'Bearer' as const,
  expiresIn: 900,
  user: {
    id: userId,
    email: 'test@example.com',
    fullName: 'Khách hàng',
    phone: null,
    status: 'ACTIVE',
    roles: ['CUSTOMER'],
    permissions: [],
  },
}
export const proposal: Action = {
  actionId: '55555555-5555-4555-8555-555555555555',
  type: 'CREATE_BOOKING',
  status: 'PENDING_CONFIRMATION',
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 300_000).toISOString(),
  data: {
    courtId: '66666666-6666-4666-8666-666666666666',
    courtName: 'Sân cầu lông An Phú',
    bookingId: null,
    bookingCode: null,
    slots: [
      {
        courtId: '66666666-6666-4666-8666-666666666666',
        date: '2026-12-15',
        startTime: '18:00:00',
        endTime: '19:00:00',
        amount: 150000,
      },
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
export const completed: ChatRun = {
  conversationId,
  clientMessageId,
  runId,
  status: 'COMPLETED',
  message: 'Đã tìm thấy sân phù hợp cho bạn.',
  actions: [],
  errorCode: null,
}
export const running: ChatRun = { ...completed, status: 'RUNNING', message: null }
export const decision: ActionDecision = {
  action: proposal,
  result: null,
  errorCode: null,
  resolvedAt: null,
}
export const envelope = (data: unknown) => Response.json({ code: 'SUCCESS', data })
export const emptyPage = {
  items: [],
  pagination: {
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
    hasNext: false,
    hasPrevious: false,
  },
}
export const frame = (type: string, data: unknown, line = '\n') =>
  `event: ${type}${line}data: ${JSON.stringify({ type, conversationId, runId, data })}${line}${line}`
export function stream(text: string, byteSize = 7) {
  const bytes = new TextEncoder().encode(text)
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += byteSize)
          controller.enqueue(bytes.slice(i, i + byteSize))
        controller.close()
      },
    }),
    { headers: { 'Content-Type': 'text/event-stream' } },
  )
}
