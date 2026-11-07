import { apiRequest } from '@/shared/api/client'
import { session } from '@/shared/auth/session'
import { tokenResponseSchema, userSchema } from '@/shared/auth/types'
import type { LoginValues } from './schemas'

export async function login(values: LoginValues) {
  const revision = session.getRevision()
  const data = await apiRequest<unknown>('/auth/login', {
    method: 'POST',
    json: values,
    auth: false,
    refresh: false,
  })
  const tokens = tokenResponseSchema.parse(data)
  if (!session.begin(tokens, revision)) throw new Error('Session changed during login.')
  return tokens.user
}

export async function logout() {
  const accessToken = session.getAccessToken()
  session.clear()
  if (accessToken) {
    await apiRequest<void>('/auth/logout', {
      method: 'POST',
      auth: false,
      refresh: false,
      headers: { Authorization: 'Bearer ' + accessToken },
    })
  }
}

export async function getMe(signal?: AbortSignal) {
  return userSchema.parse(await apiRequest<unknown>('/users/me', { signal }))
}
