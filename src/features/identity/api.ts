import { z } from 'zod'
import { apiRequest } from '@/shared/api/client'
import { session } from '@/shared/auth/session'
import { ApiError } from '@/shared/api/errors'
import { editableUserSchema, permissionSchema, roleSchema, userPageSchema } from './schemas'

const publicPost = (path: string, json: unknown) =>
  apiRequest<void>(path, { method: 'POST', json, auth: false, refresh: false })
export const registerAccount = (values: {
  email: string
  fullName: string
  phone: string
  password: string
}) => publicPost('/auth/register', values)
export const verifyEmail = (token: string) =>
  apiRequest<void>('/auth/verify-email?token=' + encodeURIComponent(token), {
    auth: false,
    refresh: false,
  })
export const resendVerification = (email: string) =>
  publicPost('/auth/resend-verification', { email })
export const forgotPassword = (email: string) => publicPost('/auth/forgot-password', { email })
export async function resetPassword(values: { email: string; otp: string; newPassword: string }) {
  session.sync()
  const sessionId = session.getSessionId()
  await publicPost('/auth/reset-password', values)
  session.sync()
  if (
    session.getSessionId() === sessionId &&
    session.getSnapshot().user?.email.toLowerCase() === values.email.toLowerCase()
  )
    session.clear()
}
export const requestPasswordOtp = (currentPassword: string) =>
  apiRequest<void>('/auth/change-password/request-otp', {
    method: 'POST',
    json: { currentPassword },
  })
async function revokeOwnSessions(path: string, json?: unknown) {
  session.sync()
  const sessionId = session.getSessionId()
  await apiRequest<void>(path, { method: 'POST', json })
  session.sync()
  if (session.getSessionId() !== sessionId)
    throw new ApiError(
      409,
      'SESSION_CHANGED',
      'Phiên đăng nhập đã thay đổi. Vui lòng kiểm tra lại tài khoản đang sử dụng.',
    )
  session.clear()
}
export const changePassword = (values: { otp: string; newPassword: string }) =>
  revokeOwnSessions('/auth/change-password', values)
export const logoutAll = () => revokeOwnSessions('/auth/logout-all')
export async function updateMe(values: { version: number; fullName: string; phone: string }) {
  const sessionId = session.getSessionId()
  const user = editableUserSchema.parse(
    await apiRequest('/users/me', { method: 'PATCH', json: values }),
  )
  session.updateUser(user, sessionId)
  return user
}
const segment = encodeURIComponent
export const identityApi = {
  async users(status: string, page: number, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(page), size: '20' })
    if (status) params.set('status', status)
    return userPageSchema.parse(await apiRequest('/users?' + params, { signal }))
  },
  async user(id: string, signal?: AbortSignal) {
    return editableUserSchema.parse(await apiRequest('/users/' + segment(id), { signal }))
  },
  async createUser(values: {
    email: string
    fullName: string
    phone: string
    roleCodes: string[]
  }) {
    return editableUserSchema.parse(await apiRequest('/users', { method: 'POST', json: values }))
  },
  async updateUser(id: string, values: { version: number; fullName: string; phone: string }) {
    return editableUserSchema.parse(
      await apiRequest('/users/' + segment(id), { method: 'PATCH', json: values }),
    )
  },
  async replaceRoles(id: string, version: number, roleCodes: string[]) {
    return editableUserSchema.parse(
      await apiRequest('/users/' + segment(id) + '/roles', {
        method: 'PUT',
        json: { version, roleCodes },
      }),
    )
  },
  async userAction(id: string, action: 'lock' | 'unlock' | 'disable', version: number) {
    return editableUserSchema.parse(
      await apiRequest('/users/' + segment(id) + '/' + action, {
        method: 'POST',
        json: { version },
      }),
    )
  },
  async roles(signal?: AbortSignal) {
    return z.array(roleSchema).parse(await apiRequest('/roles', { signal }))
  },
  async role(code: string, signal?: AbortSignal) {
    return roleSchema.parse(await apiRequest('/roles/' + segment(code), { signal }))
  },
  async permissions(module: string, signal?: AbortSignal) {
    return z
      .array(permissionSchema)
      .parse(
        await apiRequest('/permissions' + (module ? '?module=' + segment(module) : ''), { signal }),
      )
  },
  async requestPermissionChange(code: string, version: number, permissionCodes: string[]) {
    return z.object({ expiresInSeconds: z.number().positive() }).parse(
      await apiRequest('/roles/' + segment(code) + '/permissions/change-request', {
        method: 'POST',
        json: { version, permissionCodes },
      }),
    )
  },
  async applyPermissions(code: string, version: number, permissionCodes: string[], otp: string) {
    return roleSchema.parse(
      await apiRequest('/roles/' + segment(code) + '/permissions', {
        method: 'PUT',
        json: { version, permissionCodes, otp },
      }),
    )
  },
}
