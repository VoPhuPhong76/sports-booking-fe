import { test, expect } from '@playwright/test'
import { setupIdentity, signIn, envelope, selfId, targetId } from './identity-fixture.js'

test('admin opens the dedicated workspace and moderates a review with a reason', async ({
  page,
}, info) => {
  await setupIdentity(page)
  let hidden = false,
    version = 0,
    reason = ''
  await page.route('**/api/v1/admin/reviews**', async (route) => {
    if (route.request().method() === 'PUT') {
      expect(route.request().postDataJSON()).toEqual({
        version,
        hidden: !hidden,
        reason: hidden ? 'Đã xác minh' : 'Cần xác minh',
      })
      hidden = !hidden
      reason = route.request().postDataJSON().reason
      version++
      return route.fulfill({ json: envelope(null) })
    }
    return route.fulfill({
      json: envelope({
        items: [
          {
            review: {
              id: selfId,
              courtId: targetId,
              stars: 4,
              comment: 'Sân sạch, đủ ánh sáng.',
              version,
            },
            hidden,
            reason,
          },
        ],
        pagination: { hasNext: false, hasPrevious: false },
      }),
    })
  })
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill('admin@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Password123')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).toHaveURL(/\/admin$/)
  await expect(page.getByRole('heading', { name: 'Quản trị hệ thống' })).toBeVisible()
  await expect(page.locator('.admin-metrics strong').first()).toHaveText(/\d+/)
  await page.screenshot({ path: info.outputPath('admin-desktop.png') })
  await page
    .getByRole('navigation', { name: 'Quản trị hệ thống' })
    .getByRole('link', { name: 'Đánh giá sân' })
    .click()
  for (const action of ['Ẩn', 'Hiện']) {
    await page.getByRole('button', { name: action + ' đánh giá' }).click()
    await expect(page.getByRole('button', { name: 'Xác nhận' })).toBeDisabled()
    await page.getByRole('textbox').fill(action === 'Ẩn' ? 'Cần xác minh' : 'Đã xác minh')
    await page.getByRole('button', { name: 'Xác nhận' }).click()
    await expect(
      page.getByRole('heading', {
        name: action === 'Ẩn' ? '4/5 sao · Đã ẩn' : '4/5 sao · Công khai',
      }),
    ).toBeVisible()
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('heading', { name: 'Đánh giá sân', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('admin-mobile.png') })
})

test('delegated identity staff cannot moderate reviews', async ({ page }) => {
  const state = await setupIdentity(page, {
    role: 'PROVIDER',
    permissions: ['USER_READ', 'USER_READ_SELF'],
  })
  await signIn(page)
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Quản trị hệ thống' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Đánh giá sân' })).toHaveCount(0)
  await page.goto('/admin/reviews')
  await expect(page).toHaveURL(/\/403$/)
  expect(state.calls.some((call) => call.path === '/admin/reviews')).toBe(false)
})
