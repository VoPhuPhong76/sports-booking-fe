import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest, restoreSession } from './client'
import { ApiError } from './errors'
import { session } from '@/shared/auth/session'
import type { TokenResponse } from '@/shared/auth/types'

const tokens: TokenResponse = {
  accessToken: 'access-old',
  refreshToken: 'refresh-old',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'test@example.com',
    fullName: 'Test User',
    phone: null,
    status: 'ACTIVE',
    roles: ['CUSTOMER'],
    permissions: [],
  },
}
const envelope = (data: unknown) =>
  Response.json({ code: 'SUCCESS', message: 'OK', data, timestamp: '', path: '' })
const unauthorized = () =>
  Response.json({ status: 401, code: 'TOKEN_INVALID', message: 'Expired' }, { status: 401 })

beforeEach(() => {
  session.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  session.clear()
})

describe('API authentication foundation', () => {
  it('keeps public requests free of bearer tokens even while signed in', async () => {
    session.apply(tokens)
    const fetcher = vi.fn().mockResolvedValue(envelope(['FOOTBALL']))
    vi.stubGlobal('fetch', fetcher)
    expect(await apiRequest('/sports', { auth: false })).toEqual(['FOOTBALL'])
    const init = fetcher.mock.calls[0][1] as RequestInit
    expect(new Headers(init.headers).has('Authorization')).toBe(false)
  })

  it('refreshes once and retries two simultaneous unauthorized requests', async () => {
    session.apply(tokens)
    const next = { ...tokens, accessToken: 'access-new', refreshToken: 'refresh-new' }
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        await new Promise((resolve) => setTimeout(resolve, 10))
        return envelope(next)
      }
      return new Headers(init.headers).get('Authorization') === 'Bearer access-new'
        ? envelope({ id: tokens.user.id })
        : unauthorized()
    })
    vi.stubGlobal('fetch', fetcher)
    const results = await Promise.all([apiRequest('/users/me'), apiRequest('/provider/courts')])
    expect(results).toHaveLength(2)
    expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1)
    expect(session.getAccessToken()).toBe('access-new')
  })

  it.each(['offline', '503'])('can refresh an active session after %s', async (failure) => {
    session.apply(tokens)
    let available = false
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        if (url.endsWith('/auth/refresh')) {
          if (available) return envelope({ ...tokens, accessToken: 'new-access' })
          if (failure === 'offline') throw new TypeError('Failed to fetch')
          return Response.json({}, { status: 503 })
        }
        return new Headers(init.headers).get('Authorization') === 'Bearer new-access'
          ? envelope('recovered')
          : unauthorized()
      }),
    )
    await expect(apiRequest('/users/me')).rejects.toThrow()
    expect(session.getSnapshot().status).toBe('authenticated')
    expect(session.getRefreshToken()).toBe(tokens.refreshToken)
    available = true
    await expect(apiRequest('/users/me')).resolves.toBe('recovered')
  })

  it('clears a session when refresh is rejected', async () => {
    session.apply(tokens)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => unauthorized()),
    )
    await expect(apiRequest('/users/me')).rejects.toBeInstanceOf(ApiError)
    expect(session.getSnapshot().status).toBe('anonymous')
    expect(sessionStorage.getItem('sports-booking.refresh-token')).toBeNull()
  })

  it('does not resurrect a session after logout during refresh', async () => {
    session.apply(tokens)
    let release: (response: Response) => void = () => {}
    const pendingRefresh = new Promise<Response>((resolve) => {
      release = resolve
    })
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith('/auth/refresh') ? pendingRefresh : unauthorized(),
    )
    vi.stubGlobal('fetch', fetcher)
    const request = apiRequest('/users/me').catch((error: unknown) => error)
    await vi.waitFor(() => {
      expect(fetcher.mock.calls.some(([url]) => url.endsWith('/auth/refresh'))).toBe(true)
    })
    session.clear()
    release(envelope({ ...tokens, accessToken: 'late-token' }))
    expect(await request).toBeInstanceOf(ApiError)
    expect(session.getAccessToken()).toBeNull()
    expect(session.getSnapshot().user).toBeNull()
  })

  it('preserves structured field errors and handles no-content responses', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          {
            code: 'VALIDATION_FAILED',
            message: 'Invalid',
            fieldErrors: { name: 'Required' },
          },
          { status: 400 },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetcher)
    await expect(apiRequest('/courts', { auth: false })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      fieldErrors: { name: 'Required' },
    })
    expect(await apiRequest('/auth/logout', { auth: false, method: 'POST' })).toBeUndefined()
  })

  it('does not send tokens to a supplied absolute or protocol-relative URL', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    await expect(apiRequest('//outside.example/path')).rejects.toThrow()
    await expect(apiRequest('https://outside.example/path')).rejects.toThrow()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('allows restore to settle without a stored session', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    await restoreSession()
    expect(fetcher).not.toHaveBeenCalled()
  })
})
