import { expect, type Page } from '@playwright/test'

export const selfId = '11111111-1111-4111-8111-111111111111'
export const targetId = '22222222-2222-4222-8222-222222222222'
export const requiredAdmin = [
  'USER_READ',
  'USER_CREATE',
  'USER_UPDATE',
  'USER_DELETE',
  'USER_MANAGE_ROLE',
  'USER_LOCK',
  'USER_UNLOCK',
  'ROLE_READ',
  'ROLE_MANAGE',
]
export const allPermissions = [...requiredAdmin, 'USER_READ_SELF', 'USER_UPDATE_SELF', 'COURT_READ']
export const admin = {
  id: selfId,
  email: 'admin@example.com',
  fullName: 'Quản trị thử nghiệm',
  phone: '0901234567',
  status: 'ACTIVE',
  version: 4,
  roles: ['ADMIN'],
  permissions: allPermissions,
}
export const target = {
  ...admin,
  id: targetId,
  email: 'customer@example.com',
  fullName: 'Khách thử nghiệm',
  version: 2,
  roles: ['CUSTOMER'],
  permissions: ['USER_READ_SELF', 'USER_UPDATE_SELF'],
}
export const roles = [
  {
    id: 'a0000000-0000-0000-0000-000000000001',
    code: 'ADMIN',
    name: 'Quản trị viên',
    description: 'Quản trị hệ thống',
    version: 7,
    permissionCodes: requiredAdmin,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000003',
    code: 'CUSTOMER',
    name: 'Khách hàng',
    description: null,
    version: 1,
    permissionCodes: ['USER_READ_SELF'],
  },
  {
    id: 'a0000000-0000-0000-0000-000000000002',
    code: 'PROVIDER',
    name: 'Chủ sân',
    description: 'Quản lý sân',
    version: 3,
    permissionCodes: ['USER_READ_SELF', 'USER_UPDATE_SELF'],
  },
]
export const envelope = (data: unknown) => ({
  code: 'SUCCESS',
  message: 'OK',
  data,
  timestamp: '',
  path: '',
})
export async function setupIdentity(
  page: Page,
  options: { permissions?: string[]; role?: string } = {},
) {
  const state = {
    me: {
      ...admin,
      permissions: options.permissions ?? [...allPermissions],
      roles: [options.role ?? 'ADMIN'],
    },
    user: { ...target },
    roles: structuredClone(roles),
    calls: [] as { method: string; path: string; query: string; body: Record<string, unknown> }[],
    conflict: false,
    expiresInSeconds: 300,
    denied: false,
  }
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    const method = request.method()
    const body = request.postDataJSON() ?? {}
    state.calls.push({ method, path, query: url.search, body })
    const ok = (data: unknown = null, status = 200) =>
      route.fulfill({ status, json: envelope(data) })
    const fail = (code: string, status = 400) =>
      route.fulfill({ status, json: { code, status, message: code } })
    if (path === '/auth/login' || path === '/auth/refresh')
      return ok({
        accessToken: 'test-access',
        refreshToken: 'test-refresh',
        tokenType: 'Bearer',
        expiresIn: 900,
        user: state.me,
      })
    if (path === '/auth/verify-email')
      return url.searchParams.get('token') === 'valid-token'
        ? ok()
        : fail('VERIFICATION_TOKEN_INVALID')
    if (path === '/auth/register') return ok(null, 201)
    if (path === '/auth/logout' || path === '/auth/logout-all')
      return route.fulfill({ status: 204 })
    if ((path === '/bookings' || path === '/payments') && method === 'GET')
      return ok({
        items: [],
        pagination: {
          page: 0,
          size: 1,
          totalElements: 0,
          totalPages: 0,
          hasNext: false,
          hasPrevious: false,
        },
      })
    if (path === '/auth/reset-password' || path === '/auth/change-password')
      return body.otp === '123456' ? ok() : fail('OTP_INVALID')
    if (path.startsWith('/auth/')) return ok()
    if (state.denied) return fail('ACCESS_DENIED', 403)
    if (path === '/users/me') {
      if (method === 'PATCH') {
        if (state.conflict) {
          state.conflict = false
          state.me.version++
          return fail('OPTIMISTIC_LOCK_CONFLICT', 409)
        }
        expect(body.version).toBe(state.me.version)
        state.me = {
          ...state.me,
          fullName: String(body.fullName),
          phone: String(body.phone),
          version: state.me.version + 1,
        }
      }
      return ok(state.me)
    }
    if (path === '/users') {
      if (method === 'POST') {
        state.user = {
          ...state.user,
          ...body,
          roles: body.roleCodes as string[],
          version: 0,
        } as typeof state.user
        return ok(state.user, 201)
      }
      const filtered =
        !url.searchParams.get('status') || url.searchParams.get('status') === state.user.status
      return ok({
        items: filtered ? [state.user] : [],
        pagination: {
          page: Number(url.searchParams.get('page') ?? 0),
          size: 20,
          totalElements: filtered ? 1 : 0,
          totalPages: filtered ? 1 : 0,
          hasNext: false,
          hasPrevious: false,
        },
      })
    }
    if (path === '/users/' + selfId) return ok(state.me)
    if (path.startsWith('/users/' + targetId)) {
      if (method !== 'GET') {
        if (state.conflict) {
          state.conflict = false
          state.user.version++
          return fail('OPTIMISTIC_LOCK_CONFLICT', 409)
        }
        expect(body.version).toBe(state.user.version)
        if (method === 'PATCH')
          state.user = { ...state.user, fullName: String(body.fullName), phone: String(body.phone) }
        if (path.endsWith('/roles')) state.user.roles = body.roleCodes as string[]
        if (path.endsWith('/lock')) state.user.status = 'LOCKED'
        if (path.endsWith('/unlock')) state.user.status = 'ACTIVE'
        if (path.endsWith('/disable')) state.user.status = 'DISABLED'
        state.user.version++
      }
      return ok(state.user)
    }
    if (path === '/roles') return ok(state.roles)
    if (path.startsWith('/roles/')) {
      const code = path.split('/')[2]
      const role = state.roles.find((item) => item.code === code)!
      if (method !== 'GET') {
        if (state.conflict) {
          state.conflict = false
          role.version++
          return fail('OPTIMISTIC_LOCK_CONFLICT', 409)
        }
        expect(body.version).toBe(role.version)
        if (method === 'POST') return ok({ expiresInSeconds: state.expiresInSeconds }, 202)
        if (body.otp !== '123456') return fail('OTP_INVALID')
        role.permissionCodes = body.permissionCodes as string[]
        role.version++
      }
      return ok(role)
    }
    if (path === '/permissions') {
      const module = url.searchParams.get('module')
      const catalog = allPermissions.map((code, index) => ({
        id: `b0000000-0000-0000-0000-${String(index + 1).padStart(12, '0')}`,
        code,
        name: code,
        description: 'Quyền ' + code,
        module: code.split('_')[0],
      }))
      return ok(module ? catalog.filter((item) => item.module === module) : catalog)
    }
    return fail('NOT_FOUND', 404)
  })
  return state
}
export async function signIn(page: Page) {
  await page.goto('/account')
  await page.getByLabel('Email', { exact: true }).fill('admin@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Password123')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible()
  await page.goto(page.url().includes('/admin') ? '/admin/account' : '/account')
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân', exact: true })).toBeVisible()
}
