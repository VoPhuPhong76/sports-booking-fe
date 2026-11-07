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
      headers: { 'X-Auth-Transport': 'cookie' },
    })
    const tokens = tokenResponseSchema.parse(data)
    if (!session.apply(tokens, revision, true)) throw new Error('Session changed during login.')
    return tokens.user
  })
}

export async function logout() {
  const accessToken = session.getAccessToken()
  session.clear()
  if (accessToken) {
    await runAuthOperation(() =>
      apiRequest<void>('/auth/logout', {
        method: 'POST',
        auth: false,
        refresh: false,
        headers: { Authorization: 'Bearer ' + accessToken },
      }),
    )
  }
}

export async function getMe(signal?: AbortSignal) {
  return userSchema.parse(await apiRequest<unknown>('/users/me', { signal }))
}
