import { env } from '@/shared/config/env'
import { session } from '@/shared/auth/session'
import { tokenResponseSchema } from '@/shared/auth/types'
import { beginRefreshAttempt } from '@/shared/auth/refresh-attempt'
import { ApiError } from './errors'
import type { ApiResponse } from './types'

interface RequestOptions {
  expectedUserId?: string
  method?: string
  json?: unknown
  body?: BodyInit
  headers?: HeadersInit
  signal?: AbortSignal
  auth?: boolean
  refresh?: boolean
}

let refreshPromise: Promise<void> | null = null
let restorePromise: Promise<void> | null = null

function requestUrl(path: string): string {
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new Error('API paths must start with a single slash.')
  }
  return env.apiBaseUrl + path
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined
  try {
    return await response.json()
  } catch {
    return null
  }
}

function responseError(response: Response, body: unknown): ApiError {
  const value = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const fields =
    value.fieldErrors && typeof value.fieldErrors === 'object'
      ? Object.fromEntries(
          Object.entries(value.fieldErrors).filter((entry) => typeof entry[1] === 'string'),
        )
      : undefined
  return new ApiError(
    response.status,
    typeof value.code === 'string' ? value.code : 'HTTP_ERROR',
    typeof value.message === 'string'
      ? value.message
      : 'Yêu cầu chưa thực hiện được. Vui lòng thử lại.',
    fields as Record<string, string> | undefined,
  )
}

async function refreshSession(): Promise<void> {
  if (refreshPromise) return refreshPromise
  const refreshToken = session.getRefreshToken()
  const userId = session.getSnapshot().user?.id
  const sessionId = session.getSessionId()
  if (!refreshToken) throw new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Vui lòng đăng nhập.')

  const refresh = async () => {
    session.sync()
    if (sessionId && session.getSessionId() !== sessionId) {
      throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
    }
    if (session.getRefreshToken() !== refreshToken) {
      if (session.getAccessToken() && (!userId || session.getSnapshot().user?.id === userId)) return
      throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
    }
    const revision = session.getRevision()
    let completeAttempt: () => void
    try {
      completeAttempt = await beginRefreshAttempt(refreshToken)
    } catch (error) {
      if (error instanceof ApiError && error.code === 'AUTH_REFRESH_UNCERTAIN') {
        session.clear(revision)
      }
      throw error
    }
    session.sync()
    if (session.getRevision() !== revision) {
      throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
    }
    try {
      const data = await apiRequest<unknown>('/auth/refresh', {
        method: 'POST',
        json: { refreshToken },
        auth: false,
        refresh: false,
      })
      const tokens = tokenResponseSchema.parse(data)
      if (!session.apply(tokens, revision)) {
        throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
      }
      if (session.isPersisted()) completeAttempt()
    } catch (error) {
      // Any failure after dispatch may have consumed the token, including a
      // timeout, 5xx, or invalid response. Never send that token a second time.
      session.clear(revision)
      throw error
    }
  }
  // Serialize rotating refresh tokens across every tab on this origin.
  // Fail without clearing credentials if the browser cannot coordinate tabs.
  refreshPromise = runAuthOperation(refresh).finally(() => {
    refreshPromise = null
  })
  return refreshPromise
}

export function runAuthOperation<T>(operation: () => Promise<T>): Promise<T> {
  if (!navigator.locks)
    return Promise.reject(
      new ApiError(
        503,
        'AUTH_LOCK_UNAVAILABLE',
        'Trình duyệt cần hỗ trợ Web Locks và HTTPS (hoặc localhost) để giữ phiên an toàn.',
      ),
    )
  return navigator.locks.request(
    'sports-booking.auth-refresh',
    { signal: AbortSignal.timeout(30_000) },
    operation,
  )
}

export async function restoreSession(): Promise<void> {
  const status = session.getSnapshot().status
  if (status !== 'restoring' && status !== 'restore-unavailable') return
  if (!restorePromise) {
    const revision = session.getRevision()
    session.setRestoreStatus('restoring', revision)
    restorePromise = refreshSession()
      .catch((error) => {
        session.setRestoreStatus('restore-unavailable', revision, error)
      })
      .finally(() => {
        restorePromise = null
      })
  }
  await restorePromise
}

async function performRequest(path: string, options: RequestOptions): Promise<Response> {
  const expectedSessionId = session.getSessionId()
  const expectedUserId = options.expectedUserId ?? session.getSnapshot().user?.id
  session.sync()
  const authenticated = options.auth !== false
  if (
    authenticated &&
    (session.getSnapshot().user?.id !== expectedUserId ||
      session.getSessionId() !== expectedSessionId)
  ) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
  }
  const tokenUsed = authenticated ? session.getAccessToken() : null
  const userUsed = session.getSnapshot().user?.id
  const headers = new Headers(options.headers)
  if (!headers.has('Accept')) headers.set('Accept', 'application/json')
  if (tokenUsed) headers.set('Authorization', 'Bearer ' + tokenUsed)
  if (options.json !== undefined) headers.set('Content-Type', 'application/json')

  const init: RequestInit = {
    method: options.method || 'GET',
    headers,
    credentials: 'omit',
    body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
    signal: options.signal,
  }
  let response = await fetch(requestUrl(path), init)
  session.sync()

  if (
    response.status === 401 &&
    authenticated &&
    options.refresh !== false &&
    session.getRefreshToken()
  ) {
    options.signal?.throwIfAborted()
    if (
      session.getSnapshot().user?.id !== userUsed ||
      session.getSessionId() !== expectedSessionId
    ) {
      throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
    }
    if (session.getAccessToken() === tokenUsed) await refreshSession()
    session.sync()
    options.signal?.throwIfAborted()
    if (
      session.getSnapshot().user?.id !== userUsed ||
      !session.getAccessToken() ||
      session.getSessionId() !== expectedSessionId
    ) {
      throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
    }
    headers.set('Authorization', 'Bearer ' + session.getAccessToken())
    response = await fetch(requestUrl(path), { ...init, headers })
  }

  if (response.status === 401 && authenticated) {
    if (
      session.getSnapshot().user?.id === userUsed &&
      session.getAccessToken() === headers.get('Authorization')?.replace('Bearer ', '')
    ) {
      session.clear()
    }
  }
  return response
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  options = boundedOptions(options)
  const response = await performRequest(path, options)
  const body = await readBody(response)
  if (!response.ok) throw responseError(response, body)
  if (response.status === 204) return undefined as T
  if (!body || typeof body !== 'object' || !('data' in body) || !('code' in body)) {
    throw new ApiError(502, 'INVALID_RESPONSE', 'Dịch vụ trả về dữ liệu chưa hợp lệ.')
  }
  return (body as ApiResponse<T>).data
}

export async function apiBlob(path: string, options: RequestOptions = {}): Promise<Blob> {
  options = boundedOptions(options)
  const response = await performRequest(path, options)
  if (!response.ok) throw responseError(response, await readBody(response))
  return response.blob()
}

// The stream is authenticated/refreshed like REST, but its lifetime belongs to the caller.
export async function apiStream(
  path: string,
  signal: AbortSignal,
  options: Pick<RequestOptions, 'method' | 'json' | 'expectedUserId'> = {},
): Promise<Response> {
  const connection = new AbortController()
  const timer = setTimeout(
    () => connection.abort(new DOMException('Connection timed out', 'TimeoutError')),
    20_000,
  )
  try {
    const response = await performRequest(path, {
      ...options,
      headers: { Accept: 'text/event-stream' },
      signal: AbortSignal.any([signal, connection.signal]),
    })
    if (!response.ok) throw responseError(response, await readBody(response))
    if (!response.headers.get('Content-Type')?.includes('text/event-stream')) {
      await response.body?.cancel()
      throw new ApiError(502, 'INVALID_RESPONSE', 'Chưa kết nối được luồng dữ liệu.')
    }
    return response
  } finally {
    clearTimeout(timer)
  }
}

function boundedOptions(options: RequestOptions): RequestOptions {
  const timeout = AbortSignal.timeout(20_000)
  return {
    ...options,
    signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
  }
}
