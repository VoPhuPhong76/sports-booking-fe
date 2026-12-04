import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { session } from './session'
import { withCurrentUser } from './require-user'
import { apiRequest } from '../api/client'
import { beginRefreshAttempt } from './refresh-attempt'
import { tokenResponseSchema } from './types'
import type { TokenResponse } from './types'
const a: TokenResponse = {
  accessToken: 'access-a',
  refreshToken: 'refresh-a',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'a@example.test',
    fullName: 'A',
    phone: null,
    status: 'ACTIVE',
    roles: ['CUSTOMER'],
    permissions: [],
  },
}
beforeEach(() => {
  localStorage.clear()
  session.clear()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  session.clear()
})
it('never sends a mutation if storage changed to another account before its guard', async () => {
  session.apply(a)
  localStorage.setItem(
    'sports-booking.auth-session',
    JSON.stringify({
      ...a,
      accessToken: 'access-b',
      user: { ...a.user, id: '22222222-2222-4222-8222-222222222222' },
    }),
  )
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  await expect(
    withCurrentUser(a.user.id, () => apiRequest('/bookings', { method: 'POST', json: {} })),
  ).rejects.toMatchObject({ code: 'SESSION_CHANGED' })
  expect(fetcher).not.toHaveBeenCalled()
})
it('preserves memory rotation and logout when storage rejects writes', () => {
  session.apply(a)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('quota')
  })
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  session.apply({ ...a, accessToken: 'rotated', refreshToken: 'rotated-refresh' })
  session.sync()
  expect(session.getAccessToken()).toBe('rotated')
  session.clear()
  session.sync()
  expect(session.getSnapshot().status).toBe('anonymous')
})
it('persists the JSON token pair and rejects cookie protocol placeholders', () => {
  session.apply(a)
  expect(JSON.parse(localStorage.getItem('sports-booking.auth-session')!)).toMatchObject(a)
  expect(tokenResponseSchema.safeParse({ ...a, refreshToken: '__cookie__' }).success).toBe(false)
  expect(tokenResponseSchema.safeParse({ ...a, accessToken: '__memory__' }).success).toBe(false)
})
it('does not replay a consumed token even if stale credentials are restored', async () => {
  session.apply(a)
  let refreshes = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        refreshes++
        throw new TypeError('response lost after rotation')
      }
      return new Headers(init.headers).get('Authorization') === 'Bearer new-access'
        ? Response.json({ code: 'SUCCESS', data: { ok: true } })
        : Response.json({ code: 'TOKEN_INVALID' }, { status: 401 })
    }),
  )
  await expect(apiRequest('/users/me')).rejects.toThrow('response lost after rotation')
  session.apply(a)
  await expect(apiRequest('/users/me')).rejects.toMatchObject({ code: 'AUTH_REFRESH_UNCERTAIN' })
  expect(refreshes).toBe(1)
  expect(session.getSnapshot().status).toBe('anonymous')
})
it('blocks a pending token after tab closure, without a recovery time window', async () => {
  await beginRefreshAttempt('old-token')
  await expect(beginRefreshAttempt('old-token')).rejects.toMatchObject({
    code: 'AUTH_REFRESH_UNCERTAIN',
  })
  await expect(beginRefreshAttempt('new-token')).resolves.toBeTypeOf('function')
})

it('preserves uncertain attempts created by the previous frontend version', async () => {
  await beginRefreshAttempt('legacy-token')
  const marker = Object.keys(localStorage).find((key) =>
    key.startsWith('sports-booking.refresh-attempt.'),
  )!
  localStorage.setItem(
    'sports-booking.refresh-operation',
    JSON.stringify({
      fingerprint: marker.split('.').at(-1),
      startedAt: Date.now(),
      key: 'legacy-operation',
    }),
  )
  localStorage.removeItem(marker)
  await expect(beginRefreshAttempt('legacy-token')).rejects.toMatchObject({
    code: 'AUTH_REFRESH_UNCERTAIN',
  })
})

it('does not dispatch refresh when its attempt cannot be persisted', async () => {
  session.apply(a)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('quota')
  })
  const fetcher = vi
    .fn()
    .mockResolvedValue(Response.json({ code: 'TOKEN_INVALID' }, { status: 401 }))
  vi.stubGlobal('fetch', fetcher)
  await expect(apiRequest('/users/me')).rejects.toMatchObject({ code: 'AUTH_STORAGE_UNAVAILABLE' })
  expect(fetcher).toHaveBeenCalledOnce()
  expect(session.getRefreshToken()).toBe(a.refreshToken)
})

it('refuses invalid financial data before returning it to a caller', async () => {
  session.apply(a)
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        Response.json({ code: 'SUCCESS', data: { id: 'malformed-payment', amount: 'wrong' } }),
      ),
  )
  const { paymentsApi } = await import('@/features/payments/api')
  await expect(paymentsApi.detail('malformed-payment')).rejects.toMatchObject({
    code: 'INVALID_RESPONSE',
  })
})
