import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { session } from './session'
import { withCurrentUser } from './require-user'
import { apiRequest } from '../api/client'
import { refreshOperation } from './refresh-operation'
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
it('does not persist bearer tokens for the HttpOnly cookie protocol', () => {
  session.apply({ ...a, refreshToken: '__cookie__' })
  expect(session.getAccessToken()).toBe('access-a')
  expect(localStorage.getItem('sports-booking.auth-session')).not.toContain('access-a')
  expect(localStorage.getItem('sports-booking.auth-session')).not.toContain('refresh-a')
})
it('reuses the refresh operation after a lost committed response', async () => {
  session.apply(a)
  const operations: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        operations.push(new Headers(init.headers).get('Idempotency-Key')!)
        if (operations.length === 1) throw new TypeError('response lost')
        return Response.json({
          code: 'SUCCESS',
          data: { ...a, accessToken: 'new-access', refreshToken: 'new-refresh' },
        })
      }
      return new Headers(init.headers).get('Authorization') === 'Bearer new-access'
        ? Response.json({ code: 'SUCCESS', data: { ok: true } })
        : Response.json({ code: 'TOKEN_INVALID' }, { status: 401 })
    }),
  )
  await expect(apiRequest('/users/me')).rejects.toThrow('response lost')
  await expect(apiRequest('/users/me')).resolves.toEqual({ ok: true })
  expect(operations[0]).toBe(operations[1])
  expect(session.getSnapshot().status).toBe('authenticated')
})
it('refuses to replay an uncertain refresh after its recovery window', async () => {
  await refreshOperation('old-token')
  const op = JSON.parse(localStorage.getItem('sports-booking.refresh-operation')!)
  localStorage.setItem(
    'sports-booking.refresh-operation',
    JSON.stringify({ ...op, startedAt: Date.now() - 120000 }),
  )
  await expect(refreshOperation('old-token')).rejects.toMatchObject({
    code: 'AUTH_RECOVERY_EXPIRED',
  })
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
