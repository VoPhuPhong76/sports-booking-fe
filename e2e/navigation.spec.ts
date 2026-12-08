import { expect, test } from '@playwright/test'
import { setupIdentity, signIn } from './identity-fixture.js'

for (const width of [320, 390, 820, 1100]) {
  test(`customer navigation becomes a sidebar at ${width}px`, async ({ page }, info) => {
    await setupIdentity(page, { role: 'CUSTOMER', permissions: ['USER_READ_SELF'] })
    await signIn(page)
    await page.setViewportSize({ width, height: 844 })
    const toggle = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true })
    const navigation = page.getByRole('navigation', { name: 'Điều hướng chính', exact: true })
    await expect(navigation).toBeHidden()
    await expect(page.getByRole('button', { name: /^Thông báo/ })).toBeVisible()
    expect((await page.locator('.site-header').boundingBox())!.height).toBeLessThan(90)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    await page.screenshot({ path: info.outputPath(`customer-header-${width}.png`) })
    await toggle.click()
    const drawer = page.getByRole('dialog', { name: 'Menu điều hướng', exact: true })
    await expect(drawer).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(drawer.getByText('Quản trị thử nghiệm', { exact: true })).toBeVisible()
    await expect(drawer.getByRole('link', { name: 'Sân của tôi', exact: true })).toHaveCount(0)
    await expect(drawer.getByRole('button', { name: 'Đóng menu điều hướng' })).toBeFocused()
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
    const box = (await drawer.boundingBox())!
    expect(box.x).toBe(0)
    expect(box.width).toBeLessThan(width)
    expect(box.height).toBe(844)
    await page.screenshot({ path: info.outputPath(`customer-sidebar-${width}.png`) })
    await drawer.getByRole('link', { name: 'Lịch đặt của tôi', exact: true }).click()
    await expect(page).toHaveURL('/bookings')
    await expect(drawer).toHaveCount(0)
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
    await toggle.click()
    await expect(
      drawer.getByRole('link', { name: 'Lịch đặt của tôi', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await drawer.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
    await expect(page).toHaveURL('/')
    await expect(drawer).toHaveCount(0)
    await toggle.click()
    await expect(drawer.getByRole('link', { name: 'Đăng nhập', exact: true })).toBeVisible()
  })
}

test('sidebar traps focus, closes on Escape/backdrop and restores desktop navigation on resize', async ({
  page,
}) => {
  await setupIdentity(page, { role: 'PROVIDER', permissions: ['USER_READ_SELF'] })
  await signIn(page)
  await page.setViewportSize({ width: 390, height: 700 })
  const toggle = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true })
  const drawer = page.getByRole('dialog', { name: 'Menu điều hướng', exact: true })
  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(drawer.getByRole('link', { name: 'Kênh chủ sân', exact: true })).toBeVisible()
  await expect(drawer.getByRole('link', { name: 'Lịch đặt của tôi', exact: true })).toHaveCount(0)
  for (let index = 0; index < 10; index++) {
    await page.keyboard.press('Tab')
    expect(await drawer.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(toggle).toBeFocused()
  await expect(page).toHaveURL('/account')
  await toggle.click()
  await page.mouse.click(382, 350)
  await expect(drawer).toHaveCount(0)
  await toggle.click()
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(drawer).toHaveCount(0)
  await expect(toggle).toBeHidden()
  await expect(
    page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
  await page.setViewportSize({ width: 390, height: 700 })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
})

for (const width of [390, 820, 960]) {
  test(`admin navigation uses a sidebar at ${width}px without a navigation block above the toolbar`, async ({
    page,
  }, info) => {
    await setupIdentity(page)
    await signIn(page)
    await page.setViewportSize({ width, height: 700 })
    await expect(page.locator('.admin-rail')).toBeHidden()
    expect((await page.locator('.admin-toolbar').boundingBox())!.y).toBe(0)
    const toggle = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true })
    await toggle.click()
    const drawer = page.getByRole('dialog', { name: 'Menu quản trị', exact: true })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByRole('link', { name: 'Người dùng', exact: true })).toBeVisible()
    const security = drawer.getByRole('link', { name: 'Bảo mật tài khoản', exact: true })
    await security.scrollIntoViewIfNeeded()
    await expect(security).toBeInViewport()
    await expect(drawer.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeInViewport()
    await expect(drawer.getByRole('button', { name: 'Đóng menu điều hướng' })).toBeInViewport()
    await page.screenshot({ path: info.outputPath(`admin-sidebar-${width}.png`) })
    await security.click()
    await expect(page).toHaveURL('/admin/account/security')
    await expect(drawer).toHaveCount(0)
    await toggle.click()
    await page.setViewportSize({ width: 1280, height: 900 })
    await expect(drawer).toHaveCount(0)
    await expect(page.locator('.admin-rail')).toBeVisible()
    await expect(toggle).toBeHidden()
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
  })
}

test('guests can sign in from the sidebar and selecting the current route closes it', async ({
  page,
}) => {
  await setupIdentity(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/login')
  const toggle = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true })
  const drawer = page.getByRole('dialog', { name: 'Menu điều hướng', exact: true })
  await toggle.click()
  await drawer.getByRole('link', { name: 'Đăng nhập', exact: true }).click()
  await expect(drawer).toHaveCount(0)
  await toggle.click()
  await drawer.getByRole('link', { name: 'Trang chủ', exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(drawer).toHaveCount(0)
})
