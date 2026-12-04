import { expect, test, type Page } from '@playwright/test'
import { setupIdentity, signIn } from './identity-fixture.js'

async function submitLogin(page: Page) {
  await page.getByLabel('Email', { exact: true }).fill('admin@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Password123')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}

async function expectAdminShell(page: Page) {
  await expect(
    page.getByRole('navigation', { name: 'Quản trị hệ thống', exact: true }),
  ).toBeVisible()
  await expect(page.locator('.site-header, .site-footer')).toHaveCount(0)
  const links = await page
    .locator('.admin-workspace a[href]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')!))
  expect(links.every((href) => href.startsWith('/admin') || href.startsWith('#'))).toBe(true)
}

test('ADMIN takes priority over customer/provider roles and stays in its own workspace', async ({
  page,
}) => {
  const state = await setupIdentity(page)
  state.me.roles = ['ADMIN', 'CUSTOMER', 'PROVIDER']
  // A customer return path must never override the ADMIN dashboard.
  await page.goto('/account')
  await submitLogin(page)
  await expect(page).toHaveURL('/admin')
  await expectAdminShell(page)
  await expect(page.getByRole('link', { name: 'Về trang sân', exact: true })).toHaveCount(0)
  await page.reload()
  await expectAdminShell(page)
  await page.getByRole('link', { name: 'Tài khoản của tôi', exact: true }).click()
  await expect(page).toHaveURL('/admin/account')
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân', exact: true })).toBeVisible()
  await expectAdminShell(page)
  await page.getByRole('link', { name: 'Bảo mật và phiên đăng nhập', exact: true }).click()
  await expect(page).toHaveURL('/admin/account/security')
  await expectAdminShell(page)
  await page.goto('/')
  await expect(page).toHaveURL('/admin')
  await expectAdminShell(page)
  await page.goto('/management/bookings?status=CONFIRMED&page=1')
  await expect(page).toHaveURL('/admin/bookings?status=CONFIRMED&page=1')
  await expect(page.getByRole('heading', { name: 'Quản lý booking', exact: true })).toBeVisible()
  await expectAdminShell(page)
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await expect(page).toHaveURL('/admin/login')
  await expect(page.getByRole('heading', { name: 'Đăng nhập quản trị', exact: true })).toBeVisible()
  await expect(page.locator('.site-header, .site-footer')).toHaveCount(0)
})

test('admin deep links survive login and expired access restores without customer chrome', async ({
  page,
}) => {
  await setupIdentity(page)
  await page.goto('/admin/users?status=ACTIVE')
  await expect(page).toHaveURL('/admin/login')
  await expect(page.locator('.site-header, .site-footer')).toHaveCount(0)
  await submitLogin(page)
  await expect(page).toHaveURL('/admin/users?status=ACTIVE')
  await expectAdminShell(page)
  await page.evaluate(() => {
    const key = 'sports-booking.auth-session'
    const saved = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify({ ...saved, accessExpiresAt: 0 }))
  })
  await page.reload()
  await expect(page.getByRole('cell', { name: 'Khách thử nghiệm', exact: true })).toBeVisible()
  await expectAdminShell(page)
})

test('admin forbidden and unknown pages stay inside the admin layout', async ({ page }) => {
  const state = await setupIdentity(page, { permissions: [] })
  await page.goto('/admin/users')
  await submitLogin(page)
  await expect(page).toHaveURL('/admin/403')
  await expectAdminShell(page)
  expect(state.calls.some((call) => call.path === '/users')).toBe(false)
  await page.goto('/admin/missing-page')
  await expect(
    page.getByRole('heading', { name: 'Không tìm thấy trang quản trị.', exact: true }),
  ).toBeVisible()
  await expectAdminShell(page)
  await page.getByRole('link', { name: 'Về tổng quan quản trị', exact: true }).click()
  await expect(page).toHaveURL('/admin')
})

test('delegated staff cannot load admin financial routes', async ({ page }) => {
  const state = await setupIdentity(page, {
    role: 'PROVIDER',
    permissions: ['USER_READ', 'USER_READ_SELF'],
  })
  await signIn(page)
  for (const path of ['/admin/bookings', '/admin/payments']) {
    await page.goto(path)
    await expect(page).toHaveURL('/admin/403')
    await expectAdminShell(page)
  }
  expect(state.calls.some((call) => call.path === '/bookings' || call.path === '/payments')).toBe(
    false,
  )
})

test('admin password recovery stays in the admin portal', async ({ page }) => {
  await setupIdentity(page)
  await page.goto('/admin/login')
  await page.getByRole('link', { name: 'Quên mật khẩu?', exact: true }).click()
  await expect(page).toHaveURL('/admin/forgot-password')
  await page.getByLabel('Email', { exact: true }).fill('admin@example.com')
  await page.getByRole('button', { name: 'Gửi mã OTP', exact: true }).click()
  await expect(page).toHaveURL('/admin/reset-password')
  await page.getByLabel('Mã OTP', { exact: true }).fill('123456')
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Updated123')
  await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('Updated123')
  await page.getByRole('button', { name: 'Đặt mật khẩu mới', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Mật khẩu đã được đặt lại')
  await expect(page.locator('.site-header, .site-footer')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Đăng ký', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).toHaveURL('/admin/login')
})
