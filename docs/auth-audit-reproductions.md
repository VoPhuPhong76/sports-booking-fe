# Probe tái hiện lỗi auth (chỉ dùng chẩn đoán)

Đã chạy bằng Vitest trong src/shared/auth/audit-probe.test.ts, cả 3 probe đạt. File thực thi tạm đã được bỏ sau audit. Các assertion dưới đây xác nhận hành vi lỗi hiện có; khi sửa phải viết regression test theo hành vi đúng.

```typescript
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { session } from './session'
import { withCurrentUser } from './require-user'
import { apiRequest } from '../api/client'
import type { TokenResponse } from './types'
const a: TokenResponse = {
  accessToken: 'dummy-a',
  refreshToken: 'dummy-ra',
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
const b: TokenResponse = {
  ...a,
  accessToken: 'dummy-b',
  refreshToken: 'dummy-rb',
  user: { ...a.user, id: '22222222-2222-4222-8222-222222222222' },
}
beforeEach(() => session.clear())
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  session.clear()
})
it('reproduces a mutation sent under B before the A ownership guard rejects', async () => {
  session.apply(a)
  localStorage.setItem('sports-booking.auth-session', JSON.stringify(b))
  const fetcher = vi
    .fn()
    .mockResolvedValue(Response.json({ code: 'SUCCESS', data: { id: 'created' } }))
  vi.stubGlobal('fetch', fetcher)
  await expect(
    withCurrentUser(a.user.id, () => apiRequest('/bookings', { method: 'POST', json: {} })),
  ).rejects.toMatchObject({ code: 'SESSION_CHANGED' })
  expect(fetcher).toHaveBeenCalledOnce()
  expect(new Headers(fetcher.mock.calls[0][1].headers).get('Authorization')).toBe('Bearer dummy-b')
})
it('reproduces reverting a new token after storage writes fail', () => {
  session.apply(a)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('quota', 'QuotaExceededError')
  })
  session.apply({ ...a, accessToken: 'dummy-new', refreshToken: 'dummy-new-refresh' })
  expect(session.getAccessToken()).toBe('dummy-new')
  session.sync()
  expect(session.getAccessToken()).toBe('dummy-a')
})
it('reproduces logout after a committed refresh response is lost', async () => {
  session.apply(a)
  let rotated = false
  let refreshes = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.endsWith('/auth/refresh')) {
        refreshes++
        if (!rotated) {
          rotated = true
          throw new TypeError('response lost after server rotated')
        }
        return Response.json({ code: 'REFRESH_TOKEN_REUSED', message: 'revoked' }, { status: 401 })
      }
      return Response.json({ code: 'TOKEN_INVALID' }, { status: 401 })
    }),
  )
  await expect(apiRequest('/users/me')).rejects.toThrow()
  expect(session.getSnapshot().status).toBe('authenticated')
  await expect(apiRequest('/users/me')).rejects.toMatchObject({ code: 'REFRESH_TOKEN_REUSED' })
  expect(refreshes).toBe(2)
  expect(session.getSnapshot().status).toBe('anonymous')
})
```
