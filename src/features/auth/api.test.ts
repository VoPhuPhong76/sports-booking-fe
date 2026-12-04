import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { login, logout } from './api'
import { session } from '@/shared/auth/session'
import type { TokenResponse } from '@/shared/auth/types'

const tokens: TokenResponse = {
  accessToken: 'access',
  refreshToken: 'refresh',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'test@example.com',
    fullName: 'Test',
    phone: null,
    status: 'ACTIVE',
    roles: ['CUSTOMER'],
    permissions: [],
  },
}
const response = (data: unknown) => Response.json({ code: 'SUCCESS', data })
beforeEach(() => {
  localStorage.clear()
  session.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  session.clear()
})

it('logs in with JSON only and persists the returned tokens', async () => {
  const fetcher = vi.fn().mockResolvedValue(response(tokens))
  vi.stubGlobal('fetch', fetcher)
  const values = { email: tokens.user.email, password: 'password' }
  await expect(login(values)).resolves.toEqual(tokens.user)
  const init = fetcher.mock.calls[0][1] as RequestInit
  expect(JSON.parse(init.body as string)).toEqual(values)
  expect(new Headers(init.headers).has('X-Auth-Transport')).toBe(false)
  expect(new Headers(init.headers).has('Authorization')).toBe(false)
  expect(init.credentials).toBe('omit')
  expect(session.getRefreshToken()).toBe(tokens.refreshToken)
})

it('refreshes expired access before revoking the current session on logout', async () => {
  session.apply(tokens)
  const calls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push(url)
      if (url.endsWith('/auth/refresh'))
        return response({ ...tokens, accessToken: 'new-access', refreshToken: 'new-refresh' })
      if (new Headers(init.headers).get('Authorization') === 'Bearer new-access')
        return new Response(null, { status: 204 })
      return Response.json({ code: 'TOKEN_INVALID' }, { status: 401 })
    }),
  )
  await logout()
  expect(calls.map((url) => url.split('/').at(-1))).toEqual(['logout', 'refresh', 'logout'])
  expect(session.getSnapshot().status).toBe('anonymous')
})

it('clears local credentials even when logout cannot reach the server', async () => {
  session.apply(tokens)
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
  await expect(logout()).rejects.toThrow('offline')
  expect(session.getSnapshot().status).toBe('anonymous')
})

it('does not clear a newer login after a delayed logout response', async () => {
  session.apply(tokens)
  let release!: (response: Response) => void
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve
        }),
    ),
  )
  const pending = logout()
  session.apply({ ...tokens, accessToken: 'new-session' }, undefined, true)
  release(new Response(null, { status: 204 }))
  await pending
  expect(session.getAccessToken()).toBe('new-session')
})
