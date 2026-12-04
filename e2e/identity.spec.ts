import { test, expect } from '@playwright/test'
import { setupIdentity, signIn, targetId, selfId, requiredAdmin } from './identity-fixture.js'

test('register validates confirmation and submits only backend fields', async ({ page }) => {
  const state = await setupIdentity(page)
  await page.goto('/register')
  await page.getByLabel('Email', { exact: true }).fill('  New@example.com ')
  await page.getByLabel('Họ và tên').fill('Người mới')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Password123')
  await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill('Wrong123')
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page.getByText('Mật khẩu xác nhận chưa khớp.')).toBeVisible()
  expect(state.calls.filter((c) => c.path === '/auth/register')).toHaveLength(0)
  await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill('Password123')
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Đăng ký thành công')
  expect(state.calls.find((c) => c.path === '/auth/register')?.body).toEqual({
    email: 'new@example.com',
    fullName: 'Người mới',
    phone: '',
    password: 'Password123',
  })
})
test('registration displays backend field validation errors', async ({ page }) => {
  await setupIdentity(page)
  await page.route('**/api/v1/auth/register', (route) =>
    route.fulfill({
      status: 400,
      json: {
        code: 'VALIDATION_FAILED',
        message: 'Dữ liệu chưa hợp lệ.',
        fieldErrors: { email: 'Email này không được chấp nhận.' },
      },
    }),
  )
  await page.goto('/register')
  await page.getByLabel('Email', { exact: true }).fill('new@example.com')
  await page.getByLabel('Họ và tên').fill('Người mới')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Password123')
  await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill('Password123')
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page.getByText('Email này không được chấp nhận.')).toBeVisible()
})
test('verification consumes a token once and missing tokens do not call API', async ({ page }) => {
  const state = await setupIdentity(page)
  await page.goto('/verify-email?token=valid-token')
  await expect(page.getByRole('status')).toContainText('Email đã được xác minh')
  expect(state.calls.filter((c) => c.path === '/auth/verify-email')).toHaveLength(1)
  await page.goto('/verify-email')
  await expect(page.getByRole('alert')).toContainText('Liên kết thiếu mã kích hoạt')
  expect(state.calls.filter((c) => c.path === '/auth/verify-email')).toHaveLength(1)
})
test('invalid email links offer resend and resend uses a generic response with cooldown', async ({
  page,
}) => {
  await setupIdentity(page)
  await page.goto('/verify-email?token=expired')
  await expect(page.getByRole('alert')).toContainText('không hợp lệ hoặc đã hết hạn')
  await page.goto('/resend-verification')
  await page.getByLabel('Email', { exact: true }).fill('unknown@example.com')
  await page.getByRole('button', { name: 'Gửi lại email', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Nếu email đủ điều kiện')
  await expect(page.getByRole('button', { name: /Vui lòng đợi/ })).toBeDisabled()
})
test('forgot and reset password handle an invalid OTP then succeed', async ({ page }) => {
  const state = await setupIdentity(page)
  await page.goto('/forgot-password')
  await page.getByLabel('Email', { exact: true }).fill('customer@example.com')
  await page.getByRole('button', { name: 'Gửi mã OTP', exact: true }).click()
  await expect(page).toHaveURL(/reset-password/)
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('customer@example.com')
  await page.getByLabel('Mã OTP', { exact: true }).fill('000000')
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Updated123')
  await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Updated123')
  await page.getByRole('button', { name: 'Đặt mật khẩu mới', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Mã OTP chưa đúng')
  await page.getByLabel('Mã OTP', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'Đặt mật khẩu mới', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Mật khẩu đã được đặt lại')
  expect(state.calls.find((c) => c.path === '/auth/forgot-password')?.body).toEqual({
    email: 'customer@example.com',
  })
  expect(state.calls.filter((c) => c.path === '/auth/reset-password').at(-1)?.body).toEqual({
    email: 'customer@example.com',
    otp: '123456',
    newPassword: 'Updated123',
  })
})
test('rate limits remain visible and do not show a false success', async ({ page }) => {
  await setupIdentity(page)
  await page.route('**/api/v1/auth/resend-verification', (route) =>
    route.fulfill({ status: 429, json: { code: 'TOO_MANY_REQUESTS' } }),
  )
  await page.goto('/resend-verification')
  await page.getByLabel('Email', { exact: true }).fill('test@example.com')
  await page.getByRole('button', { name: 'Gửi lại email', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('quá nhiều yêu cầu')
  await expect(page.getByRole('status')).toHaveCount(0)
})
test('profile edits use the current version and update the header', async ({ page }) => {
  const state = await setupIdentity(page)
  await signIn(page)
  await page.getByLabel('Họ và tên').fill('Tên được cập nhật')
  await page.getByRole('button', { name: 'Lưu thông tin', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Đã cập nhật thông tin cá nhân')
  await expect(page.locator('.account-name')).toHaveText('Tên được cập nhật')
  expect(
    state.calls.find((c) => c.path === '/users/me' && c.method === 'PATCH')?.body.version,
  ).toBe(4)
})
test('profile conflicts block writes until explicit reload with the new version', async ({
  page,
}) => {
  const state = await setupIdentity(page)
  await signIn(page)
  state.conflict = true
  await page.getByLabel('Họ và tên').fill('Tên bị xung đột')
  await page.getByRole('button', { name: 'Lưu thông tin', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Lưu thông tin', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Tải lại thông tin', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Lưu thông tin', exact: true })).toBeEnabled()
  await page.getByLabel('Họ và tên').fill('Tên sau khi tải lại')
  await page.getByRole('button', { name: 'Lưu thông tin', exact: true }).click()
  await expect(page.locator('.account-name')).toHaveText('Tên sau khi tải lại')
  expect(
    state.calls
      .filter((c) => c.path === '/users/me' && c.method === 'PATCH')
      .map((c) => c.body.version),
  ).toEqual([4, 5])
})
test('change-password uses current password then OTP and signs out', async ({ page }) => {
  const state = await setupIdentity(page)
  await signIn(page)
  await page.getByRole('link', { name: 'Bảo mật và phiên đăng nhập' }).click()
  await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Password123')
  await page.getByRole('button', { name: 'Yêu cầu OTP đổi mật khẩu', exact: true }).click()
  await page.getByLabel('Mã OTP', { exact: true }).fill('123456')
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Updated123')
  await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Updated123')
  await page.getByRole('button', { name: 'Xác nhận đổi mật khẩu', exact: true }).click()
  await expect(page).toHaveURL(/login/)
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem('sports-booking.auth-session') ?? 'null'),
    ),
  ).toBeNull()
  expect(state.calls.find((c) => c.path === '/auth/change-password/request-otp')?.body).toEqual({
    currentPassword: 'Password123',
  })
  expect(state.calls.find((c) => c.path === '/auth/change-password')?.body).toEqual({
    otp: '123456',
    newPassword: 'Updated123',
  })
})
test('logout-all requires confirmation and clears the session on success', async ({ page }) => {
  const state = await setupIdentity(page)
  await signIn(page)
  await page.goto('/account/security')
  await page.getByRole('button', { name: 'Đăng xuất tất cả thiết bị', exact: true }).click()
  await page.getByRole('button', { name: 'Hủy', exact: true }).click()
  expect(state.calls.filter((c) => c.path === '/auth/logout-all')).toHaveLength(0)
  await page.getByRole('button', { name: 'Đăng xuất tất cả thiết bị', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(page).toHaveURL(/login/)
  expect(state.calls.filter((c) => c.path === '/auth/logout-all')).toHaveLength(1)
})
test('admin creates, edits, assigns roles, locks, unlocks and disables users', async ({ page }) => {
  const state = await setupIdentity(page)
  await signIn(page)
  await page.getByRole('link', { name: 'Tổng quan', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Quản trị hệ thống', exact: true })).toBeVisible()
  await page.goto('/admin/users/new')
  await page.getByLabel('Email', { exact: true }).fill('created@example.com')
  await page.getByLabel('Họ và tên').fill('Tài khoản mới')
  await page.getByRole('checkbox', { name: /Khách hàng/ }).check()
  await page.getByRole('button', { name: 'Tạo tài khoản và gửi email', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(targetId))
  await page.getByLabel('Họ và tên').fill('Tài khoản chỉnh sửa')
  await page.getByRole('button', { name: 'Lưu thông tin người dùng', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Tài khoản chỉnh sửa', exact: true }),
  ).toBeVisible()
  await page.getByRole('checkbox', { name: /Chủ sân/ }).check()
  await page.getByRole('button', { name: 'Lưu vai trò', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(page.locator('.info-list')).toContainText('PROVIDER')
  for (const [label, next] of [
    ['Khóa tài khoản', 'Mở khóa tài khoản'],
    ['Mở khóa tài khoản', 'Khóa tài khoản'],
  ] as const) {
    await page.getByRole('button', { name: label, exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click()
    await expect(page.getByRole('button', { name: next, exact: true })).toBeEnabled()
  }
  await page.getByRole('button', { name: 'Vô hiệu hóa tài khoản', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(page.locator('.info-list')).toContainText('Đã vô hiệu hóa')
  const writes = state.calls.filter(
    (c) => c.path.startsWith('/users/' + targetId) && c.method !== 'GET',
  )
  expect(writes.map((c) => c.body.version)).toEqual([0, 1, 2, 3, 4])
})
test('admin user lists filter by status and show an empty result', async ({ page }) => {
  const state = await setupIdentity(page)
  await signIn(page)
  await page.goto('/admin/users')
  await expect(page.getByRole('cell', { name: 'Khách thử nghiệm', exact: true })).toBeVisible()
  await page.getByLabel('Trạng thái tài khoản').selectOption('LOCKED')
  await expect(page.getByRole('heading', { name: 'Không có tài khoản phù hợp' })).toBeVisible()
  expect(state.calls.filter((c) => c.path === '/users').at(-1)?.query).toContain('status=LOCKED')
})
test('admin cannot lock, disable or replace their own roles', async ({ page }) => {
  await setupIdentity(page)
  await signIn(page)
  await page.goto('/admin/users/' + selfId)
  for (const name of ['Khóa tài khoản', 'Vô hiệu hóa tài khoản', 'Lưu vai trò'])
    await expect(page.getByRole('button', { name, exact: true })).toBeDisabled()
})
test('administration uses exact permissions and protects direct URLs', async ({ page }) => {
  const state = await setupIdentity(page, { permissions: ['USER_READ_SELF'], role: 'ADMIN' })
  await signIn(page)
  await page.goto('/admin')
  await expect(
    page
      .getByRole('navigation', { name: 'Quản trị hệ thống' })
      .getByRole('link', { name: 'Đánh giá sân' }),
  ).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toHaveCount(0)
  await page.goto('/admin/users')
  await expect(
    page.getByRole('heading', { name: 'Bạn chưa có quyền truy cập.', exact: true }),
  ).toBeVisible()
  expect(state.calls.filter((c) => c.path === '/users')).toHaveLength(0)
})
test('read-only staff can read users but cannot change them or open create routes', async ({
  page,
}) => {
  await setupIdentity(page, { permissions: ['USER_READ', 'USER_READ_SELF'], role: 'CUSTOMER' })
  await signIn(page)
  await page.goto('/admin/users/' + targetId)
  await expect(
    page.getByRole('heading', { name: 'Chi tiết người dùng', exact: true }),
  ).toBeVisible()
  for (const name of [
    'Khóa tài khoản',
    'Vô hiệu hóa tài khoản',
    'Lưu vai trò',
    'Lưu thông tin người dùng',
  ])
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  await page.goto('/admin/users/new')
  await expect(
    page.getByRole('heading', { name: 'Bạn chưa có quyền truy cập.', exact: true }),
  ).toBeVisible()
})
test('roles show details and CUSTOMER remains immutable', async ({ page }) => {
  const state = await setupIdentity(page)
  await signIn(page)
  await page.goto('/admin/roles')
  await page.getByRole('link', { name: /Khách hàng CUSTOMER/ }).click()
  await expect(page.getByRole('heading', { name: 'Vai trò CUSTOMER', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Yêu cầu OTP thay đổi quyền' })).toHaveCount(0)
  await expect(page.getByRole('checkbox').first()).toBeDisabled()
  expect(
    state.calls.filter((c) => c.path.startsWith('/roles/') && c.method === 'POST'),
  ).toHaveLength(0)
})
test('permission updates freeze selection, retain versions and validate OTP', async ({ page }) => {
  const state = await setupIdentity(page)
  await signIn(page)
  await page.goto('/admin/roles/PROVIDER')
  await page.getByRole('checkbox', { name: /^COURT_READ/ }).check()
  await page.getByRole('button', { name: 'Yêu cầu OTP thay đổi quyền', exact: true }).click()
  await expect(page.getByRole('checkbox').first()).toBeDisabled()
  await page.getByLabel('OTP xác nhận quyền', { exact: true }).fill('000000')
  await page.getByRole('button', { name: 'Xác nhận cập nhật quyền', exact: true }).click()
  await expect(page.getByText(/Mã OTP chưa đúng/).first()).toBeVisible()
  let release!: () => void
  const barrier = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/v1/roles/PROVIDER/permissions', async (route) => {
    await barrier
    await route.fallback()
  })
  await page.getByLabel('OTP xác nhận quyền', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'Xác nhận cập nhật quyền', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Hủy yêu cầu và chọn lại quyền', exact: true }),
  ).toBeDisabled()
  release()
  await expect(page.getByRole('status')).toContainText('Đã cập nhật quyền của vai trò')
  const request = state.calls.find((c) => c.path.endsWith('/permissions/change-request'))!
  const applied = state.calls.filter((c) => c.path === '/roles/PROVIDER/permissions').at(-1)!
  expect(request.body.version).toBe(3)
  expect(applied.body).toEqual({ ...request.body, otp: '123456' })
})
test('expired permission OTP cannot submit a write', async ({ page }) => {
  const state = await setupIdentity(page)
  state.expiresInSeconds = 1
  await signIn(page)
  await page.goto('/admin/roles/PROVIDER')
  await page.getByRole('button', { name: 'Yêu cầu OTP thay đổi quyền', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('OTP đã hết hạn')
  await expect(
    page.getByRole('button', { name: 'Xác nhận cập nhật quyền', exact: true }),
  ).toHaveCount(0)
  expect(state.calls.filter((c) => c.method === 'PUT')).toHaveLength(0)
})
test('role conflicts require reload and a fresh OTP request', async ({ page }) => {
  const state = await setupIdentity(page)
  await signIn(page)
  await page.goto('/admin/roles/PROVIDER')
  state.conflict = true
  await page.getByRole('button', { name: 'Yêu cầu OTP thay đổi quyền', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Yêu cầu OTP thay đổi quyền', exact: true }),
  ).toBeDisabled()
  await page.getByRole('button', { name: 'Tải lại thông tin', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Yêu cầu OTP thay đổi quyền', exact: true }),
  ).toBeEnabled()
  await page.getByRole('button', { name: 'Yêu cầu OTP thay đổi quyền', exact: true }).click()
  await expect(page.getByLabel('OTP xác nhận quyền', { exact: true })).toBeVisible()
  expect(
    state.calls
      .filter((c) => c.path.endsWith('/permissions/change-request'))
      .map((c) => c.body.version),
  ).toEqual([3, 4])
})
test('ADMIN retains required permissions and changing own role signs out', async ({ page }) => {
  await setupIdentity(page)
  await signIn(page)
  await page.goto('/admin/roles/ADMIN')
  await expect(page.getByRole('checkbox', { name: /^USER_READ USER_READ/ })).toBeDisabled()
  await page.getByRole('checkbox', { name: /^COURT_READ/ }).check()
  await page.getByRole('button', { name: 'Yêu cầu OTP thay đổi quyền', exact: true }).click()
  await page.getByLabel('OTP xác nhận quyền', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'Xác nhận cập nhật quyền', exact: true }).click()
  await expect(page).toHaveURL(/login/)
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem('sports-booking.auth-session') ?? 'null'),
    ),
  ).toBeNull()
})
test('permissions filter is sent to backend and admin mobile layout fits', async ({ page }) => {
  const state = await setupIdentity(page)
  await signIn(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/admin/permissions')
  await page.getByLabel('Nhóm chức năng', { exact: true }).fill('ROLE')
  await page.getByRole('button', { name: 'Lọc quyền', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'ROLE_READ', exact: true }).first()).toBeVisible()
  await expect
    .poll(() => state.calls.filter((c) => c.path === '/permissions').at(-1)?.query)
    .toBe('?module=ROLE')
  await expect(
    page.getByRole('region', { name: 'Danh sách quyền', exact: true }).locator('[aria-busy]'),
  ).toHaveAttribute('aria-busy', 'false')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.goto('/admin/users')
  await expect(page.getByRole('cell', { name: 'Khách thử nghiệm', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
test('backend access-denied remains visible without a false successful list', async ({ page }) => {
  const state = await setupIdentity(page)
  await signIn(page)
  state.denied = true
  await page.goto('/admin/users')
  await expect(
    page.getByRole('heading', { name: 'Chưa tải được dữ liệu', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Bạn chưa có quyền thực hiện chức năng này.')).toBeVisible()
})
test('anonymous direct admin access returns to the requested URL after login', async ({ page }) => {
  await setupIdentity(page)
  await page.goto('/admin/roles/PROVIDER')
  await expect(page).toHaveURL(/login/)
  await page.getByLabel('Email', { exact: true }).fill('admin@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Password123')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Vai trò PROVIDER', exact: true })).toBeVisible()
})
test('seeded admin without self-profile permission lands on the admin dashboard', async ({
  page,
}) => {
  const state = await setupIdentity(page, { permissions: requiredAdmin })
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill('admin@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Password123')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Quản trị hệ thống', exact: true })).toBeVisible()
  expect(state.calls.some((call) => call.path === '/users/me')).toBe(false)
})
