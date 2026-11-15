import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerSchema, resetPasswordSchema, editableUserSchema, roleSchema } from './schemas'
import { canAdmin } from './access'
import { session } from '@/shared/auth/session'
import { changePassword, logoutAll, updateMe } from './api'
import { apiRequest } from '@/shared/api/client'
import type { TokenResponse } from '@/shared/auth/types'

const tokens: TokenResponse = {
  accessToken: 'old',
  refreshToken: 'old-refresh',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'test@example.com',
    fullName: 'Test',
    phone: null,
    status: 'ACTIVE',
    roles: ['ADMIN'],
    permissions: ['USER_READ'],
    version: 4,
  },
}
const envelope = (data: unknown) => Response.json({ code: 'SUCCESS', message: 'OK', data })
beforeEach(() => session.clear())
afterEach(() => {
  vi.unstubAllGlobals()
  session.clear()
})

describe('Identity input and concurrency contracts', () => {
  it('rejects mismatching confirmation, weak passwords and malformed OTP', () => {
    const registration = {
      email: '  TEST@example.com ',
      fullName: ' Test ',
      phone: '+84 123',
      password: 'Password123',
      confirmPassword: 'Password123',
    }
    expect(registerSchema.parse(registration).email).toBe('test@example.com')
    expect(
      registerSchema.safeParse({ ...registration, confirmPassword: 'different' }).success,
    ).toBe(false)
    expect(
      registerSchema.safeParse({
        ...registration,
        password: '12345678',
        confirmPassword: '12345678',
      }).success,
    ).toBe(false)
    expect(
      resetPasswordSchema.safeParse({
        email: 'test@example.com',
        otp: '12345x',
        newPassword: 'Password123',
        confirmPassword: 'Password123',
      }).success,
    ).toBe(false)
  })
  it('requires server versions before editing users and roles', () => {
    expect(editableUserSchema.safeParse({ ...tokens.user, version: undefined }).success).toBe(false)
    expect(editableUserSchema.safeParse({ ...tokens.user, version: -1 }).success).toBe(false)
    expect(
      roleSchema.safeParse({
        id: tokens.user.id,
        code: 'ADMIN',
        name: 'Admin',
        description: null,
        permissionCodes: [],
        version: undefined,
      }).success,
    ).toBe(false)
  })
  it('allows moderators and delegated identity staff into the admin workspace', () => {
    expect(canAdmin({ ...tokens.user, permissions: [] })).toBe(true)
    expect(canAdmin({ ...tokens.user, roles: ['CUSTOMER'], permissions: [] })).toBe(false)
    expect(canAdmin({ ...tokens.user, roles: ['PROVIDER'] })).toBe(true)
  })
})
describe('Sensitive session operations', () => {
  it('refreshes authenticated password commands and clears the resulting revoked session', async () => {
    session.apply(tokens)
    const next = { ...tokens, accessToken: 'new', refreshToken: 'new-refresh' }
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) return envelope(next)
      return new Headers(init.headers).get('Authorization') === 'Bearer new'
        ? envelope(null)
        : Response.json({ code: 'TOKEN_INVALID' }, { status: 401 })
    })
    vi.stubGlobal('fetch', fetcher)
    await changePassword({ otp: '123456', newPassword: 'Password123' })
    expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1)
    expect(session.getSnapshot().status).toBe('anonymous')
  })
  it('keeps the session when logout-all fails', async () => {
    session.apply(tokens)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ code: 'INTERNAL_ERROR' }, { status: 500 })),
    )
    await expect(logoutAll()).rejects.toThrow()
    expect(session.getAccessToken()).toBe('old')
  })
  it('does not clear a newer login from another tab when an earlier logout-all finishes', async () => {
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
    const pending = logoutAll().catch((error: unknown) => error)
    localStorage.setItem(
      'sports-booking.auth-session',
      JSON.stringify({ ...tokens, accessToken: 'new-login', sessionId: 'other-tab-session' }),
    )
    release(new Response(null, { status: 204 }))
    expect(await pending).toMatchObject({ code: 'SESSION_CHANGED' })
    expect(session.getAccessToken()).toBe('new-login')
  })
  it('does not let an old profile response replace the user of a newer login', async () => {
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
    const pending = updateMe({ fullName: 'Updated', phone: '', version: 4 })
    session.apply(
      { ...tokens, user: { ...tokens.user, fullName: 'New login' } },
      session.getRevision(),
      true,
    )
    release(envelope({ ...tokens.user, fullName: 'Updated', version: 5 }))
    await pending
    expect(session.getSnapshot().user?.fullName).toBe('New login')
  })
  it('never refreshes public authentication requests', async () => {
    session.apply(tokens)
    const fetcher = vi
      .fn()
      .mockResolvedValue(Response.json({ code: 'INVALID_CREDENTIALS' }, { status: 401 }))
    vi.stubGlobal('fetch', fetcher)
    await expect(apiRequest('/auth/login', { auth: false, refresh: false })).rejects.toThrow()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(session.getAccessToken()).toBe('old')
  })
})
