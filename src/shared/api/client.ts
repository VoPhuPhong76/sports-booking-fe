import { env } from '@/shared/config/env'
import { session } from '@/shared/auth/session'
import { tokenResponseSchema } from '@/shared/auth/types'
import { ApiError } from './errors'
import type { ApiResponse } from './types'

interface RequestOptions {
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
  const revision = session.getRevision()
  if (!refreshToken) throw new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Vui lòng đăng nhập.')

  refreshPromise = (async () => {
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
    } catch (error) {
      session.clear(revision)
      throw error
    }
  })().finally(() => {
    refreshPromise = null
  })
  return refreshPromise
}

export async function restoreSession(): Promise<void> {
  if (session.getSnapshot().status !== 'restoring') return
  if (!restorePromise) {
    restorePromise = refreshSession()
      .catch(() => {
        // The refresh attempt clears an invalid session; the login page remains usable.
      })
      .finally(() => {
        restorePromise = null
      })
  }
  await restorePromise
}

async function performRequest(path: string, options: RequestOptions): Promise<Response> {
  const authenticated = options.auth !== false
  const tokenUsed = authenticated ? session.getAccessToken() : null
  const userUsed = session.getSnapshot().user?.id
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (tokenUsed) headers.set('Authorization', 'Bearer ' + tokenUsed)
  if (options.json !== undefined) headers.set('Content-Type', 'application/json')

  const init: RequestInit = {
    method: options.method || 'GET',
    headers,
    body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
    signal: options.signal,
  }
  let response = await fetch(requestUrl(path), init)

  if (
    response.status === 401 &&
    authenticated &&
    options.refresh !== false &&
    !path.startsWith('/auth/') &&
    session.getRefreshToken()
  ) {
    options.signal?.throwIfAborted()
    if (session.getSnapshot().user?.id !== userUsed) {
      throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
    }
    if (session.getAccessToken() === tokenUsed) await refreshSession()
    options.signal?.throwIfAborted()
    if (session.getSnapshot().user?.id !== userUsed || !session.getAccessToken()) {
      throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
    }
    headers.set('Authorization', 'Bearer ' + session.getAccessToken())
    response = await fetch(requestUrl(path), { ...init, headers })
  }

  if (response.status === 401 && authenticated && !path.startsWith('/auth/')) {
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
  const response = await performRequest(path, options)
  if (!response.ok) throw responseError(response, await readBody(response))
  return response.blob()
}
