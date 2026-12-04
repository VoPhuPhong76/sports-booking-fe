import { apiRequest, runAuthOperation } from '@/shared/api/client'
import { session } from '@/shared/auth/session'
import { tokenResponseSchema, userSchema } from '@/shared/auth/types'
import type { LoginValues } from './schemas'

export async function login(values: LoginValues) {
  session.sync()
  const revision = session.getRevision()
  return runAuthOperation(async () => {
    session.sync()
    if (revision !== session.getRevision()) throw new Error('Session changed during login.')
    const data = await apiRequest<unknown>('/auth/login', {
      method: 'POST',
      json: values,
      auth: false,
      refresh: false,
    })
    const tokens = tokenResponseSchema.parse(data)
    if (!session.apply(tokens, revision, true)) throw new Error('Session changed during login.')
    return tokens.user
  })
}

export async function logout() {
  session.sync()
  const sessionId = session.getSessionId()
  try {
    if (session.getAccessToken() || session.getRefreshToken()) {
      // Allow the normal 401 refresh flow before revoking the device session.
      // Do not hold the refresh lock while making a request that may refresh.
      await apiRequest<void>('/auth/logout', { method: 'POST' })
    }
  } finally {
    session.sync()
    if (session.getSessionId() === sessionId) session.clear()
  }
}

export async function getMe(signal?: AbortSignal) {
  return userSchema.parse(await apiRequest<unknown>('/users/me', { signal }))
}
