import { apiRequest, apiStream } from '@/shared/api/client'
import { parseResponse } from '@/shared/api/schema'
import { ApiError } from '@/shared/api/errors'
import { consumeEventStream } from '@/features/notifications/event-stream'
import {
  conversationSchema,
  conversationPageSchema,
  messagePageSchema,
  runSchema,
  decisionSchema,
  eventSchema,
  type ChatRequest,
  type ChatEvent,
  type ChatRun,
} from './schemas'

const route = (id: string) => encodeURIComponent(id)
export const aiKeys = {
  conversations: (user: string) => ['ai', user, 'conversations'] as const,
  messages: (user: string, id: string) => ['ai', user, 'messages', id] as const,
  run: (user: string, id: string) => ['ai', user, 'run', id] as const,
  action: (user: string, id: string) => ['ai', user, 'action', id] as const,
}
export const aiApi = {
  conversations: async (user: string, page: number, signal?: AbortSignal) =>
    parseResponse(
      conversationPageSchema,
      await apiRequest(`/ai/conversations?page=${page}&size=20`, { expectedUserId: user, signal }),
    ),
  conversation: async (user: string, id: string, signal?: AbortSignal) =>
    parseResponse(
      conversationSchema,
      await apiRequest('/ai/conversations/' + route(id), { expectedUserId: user, signal }),
    ),
  messages: async (user: string, id: string, page: number, signal?: AbortSignal) =>
    parseResponse(
      messagePageSchema,
      await apiRequest(`/ai/conversations/${route(id)}/messages?page=${page}&size=20`, {
        expectedUserId: user,
        signal,
      }),
    ),
  run: async (user: string, id: string, signal?: AbortSignal) =>
    parseResponse(
      runSchema,
      await apiRequest('/ai/runs/' + route(id), { expectedUserId: user, signal }),
    ),
  chat: async (user: string, request: ChatRequest, signal?: AbortSignal) =>
    parseResponse(
      runSchema,
      await apiRequest('/ai/chat', { method: 'POST', json: request, expectedUserId: user, signal }),
    ),
  action: async (user: string, id: string, signal?: AbortSignal) =>
    parseResponse(
      decisionSchema,
      await apiRequest('/ai/actions/' + route(id), { expectedUserId: user, signal }),
    ),
  decide: async (user: string, id: string, decision: 'confirm' | 'reject', signal?: AbortSignal) =>
    parseResponse(
      decisionSchema,
      await apiRequest(`/ai/actions/${route(id)}/${decision}`, {
        method: 'POST',
        expectedUserId: user,
        signal,
      }),
    ),
}
export const isRunning = (run: ChatRun) => run.status === 'PENDING' || run.status === 'RUNNING'

export function aiError(error: unknown): string {
  const code = error instanceof ApiError ? error.code : typeof error === 'string' ? error : ''
  const messages: Record<string, string> = {
    AI_CHAT_BUSY: 'Hội thoại đang xử lý một yêu cầu. Hãy kiểm tra lại sau ít phút.',
    AI_CHAT_REQUEST_CONFLICT:
      'Mã tin nhắn đã được sử dụng cho nội dung khác. Hãy bắt đầu hội thoại mới.',
    AI_CHAT_DAILY_LIMIT_EXCEEDED:
      'Bạn đã đạt giới hạn 20 tin nhắn hôm nay. Vui lòng quay lại ngày mai.',
    AI_CHAT_STREAM_LIMIT: 'Trợ lý đang bận. Vui lòng chờ một chút rồi thử lại.',
    AI_CHAT_NOT_FOUND: 'Hội thoại hoặc phản hồi không còn truy cập được. Hãy tạo hội thoại mới.',
    AI_ACTION_NOT_FOUND: 'Đề xuất không còn truy cập được.',
    AI_ACTION_DECISION_CONFLICT: 'Đề xuất đã được xử lý ở nơi khác. Hãy cập nhật trạng thái.',
    AI_ACTION_CUSTOMER_REQUIRED: 'Bạn cần tài khoản khách hàng để xác nhận đề xuất.',
    AI_CHAT_FAILED: 'Trợ lý chưa thể hoàn thành yêu cầu. Bạn có thể gửi một tin nhắn mới.',
    AI_CHAT_TRACE_INVALID: 'Phản hồi chưa hợp lệ. Vui lòng gửi lại yêu cầu bằng tin nhắn mới.',
    AI_ACTION_EXPIRED: 'Đề xuất đã hết hạn. Hãy nhờ trợ lý tạo đề xuất mới.',
    AI_RESULT_PENDING: 'Yêu cầu vẫn đang xử lý. Bạn có thể kiểm tra lại kết quả.',
    AI_CHAT_INVALID_REQUEST: 'Nhập nội dung từ 1 đến 20.000 ký tự để gửi cho trợ lý.',
    LLM_UNAVAILABLE: 'Trợ lý AI hiện chưa khả dụng. Vui lòng quay lại sau.',
    LLM_UPSTREAM_ERROR: 'Dịch vụ AI đang gián đoạn. Bạn có thể gửi lại bằng tin nhắn mới.',
    LLM_TOOL_LIMIT: 'Yêu cầu cần quá nhiều bước xử lý. Hãy chia thành các câu hỏi nhỏ hơn.',
    LLM_CONTEXT_LIMIT: 'Hội thoại đã quá dài. Hãy bắt đầu hội thoại mới với yêu cầu ngắn hơn.',
    LLM_CONTEXT_COMPACTION_REQUIRED: 'Chưa tổng hợp được lịch sử. Hãy bắt đầu hội thoại mới.',
    LLM_INVALID_CONTEXT: 'Không đọc được ngữ cảnh hội thoại. Hãy bắt đầu hội thoại mới.',
    LLM_INVALID_STRUCTURED_OUTPUT:
      'Trợ lý chưa tạo được phản hồi hợp lệ. Bạn có thể gửi tin nhắn mới.',
    LLM_INVALID_RESPONSE: 'Trợ lý chưa trả về nội dung hợp lệ. Bạn có thể gửi tin nhắn mới.',
  }
  if (messages[code]) return messages[code]
  if (error instanceof ApiError && error.status === 401)
    return 'Phiên đăng nhập đã thay đổi. Vui lòng đăng nhập lại.'
  if (error instanceof ApiError && error.status === 403)
    return 'Tài khoản chưa có quyền sử dụng chức năng này.'
  if (error instanceof ApiError && error.status === 429)
    return 'Bạn gửi yêu cầu quá nhanh. Vui lòng chờ rồi thử lại.'
  return 'Chưa nhận được kết quả. Kiểm tra kết nối rồi thử lại; yêu cầu cũ sẽ được khôi phục.'
}

function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })
}

// A disconnected stream does not cancel the backend run. Recover the same UUID;
// never generate a replacement request automatically.
export async function sendChat(
  user: string,
  request: ChatRequest,
  signal: AbortSignal,
  onEvent: (event: ChatEvent) => void,
  knownRunId?: string,
): Promise<ChatRun> {
  let runId = knownRunId
  let result: ChatRun | undefined
  const validateRun = (value: ChatRun) => {
    if (
      value.clientMessageId !== request.clientMessageId ||
      (request.conversationId && value.conversationId !== request.conversationId) ||
      (runId && value.runId !== runId)
    )
      throw new ApiError(502, 'INVALID_RESPONSE', 'Invalid run result')
    return value
  }
  if (!runId) {
    try {
      const streamSignal = AbortSignal.any([signal, AbortSignal.timeout(190_000)])
      const response = await apiStream('/ai/chat/stream', streamSignal, {
        method: 'POST',
        json: request,
        expectedUserId: user,
      })
      if (!response.body) throw new Error('Missing response body')
      await consumeEventStream(
        response.body,
        streamSignal,
        (frame) => {
          if (result) return
          const event = parseResponse(eventSchema, JSON.parse(frame.data))
          if (event.type !== frame.event) throw new Error('Invalid event type')
          if (
            request.conversationId &&
            event.conversationId &&
            event.conversationId !== request.conversationId
          )
            throw new Error('Conversation changed')
          if (
            event.type === 'run.started' &&
            (event.data as { clientMessageId?: string })?.clientMessageId !==
              request.clientMessageId
          )
            throw new Error('Message changed')
          if (event.runId) {
            if (runId && runId !== event.runId) throw new Error('Run changed')
            runId = event.runId
          }
          if (
            ['run.completed', 'run.failed', 'run.cancelled', 'run.snapshot'].includes(event.type)
          ) {
            const candidate = validateRun(parseResponse(runSchema, event.data))
            if (candidate.conversationId !== event.conversationId)
              throw new Error('Invalid run result')
            result = candidate
          }
          onEvent(event)
        },
        { maxFrameSize: 1_048_576, complete: () => Boolean(result) },
      )
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof ApiError && error.status < 500 && error.code !== 'INVALID_RESPONSE')
        throw error
      // A known run can always be read; no second generation is necessary.
    }
  }
  signal.throwIfAborted()
  if (result && !isRunning(result)) return result
  if (!runId) {
    result = validateRun(await aiApi.chat(user, request, signal))
    runId = result.runId
    onEvent({ type: 'run.snapshot', conversationId: result.conversationId, runId, data: result })
    if (!isRunning(result)) return result
  }
  for (let attempt = 0; attempt < 90; attempt++) {
    result = validateRun(await aiApi.run(user, runId, signal))
    onEvent({ type: 'run.snapshot', conversationId: result.conversationId, runId, data: result })
    if (!isRunning(result)) return result
    await delay(2000, signal)
  }
  throw new ApiError(409, 'AI_RESULT_PENDING', 'Run still processing')
}
