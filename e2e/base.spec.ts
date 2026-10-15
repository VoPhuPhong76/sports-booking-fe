import { expect, test, type Page } from '@playwright/test'

const sportId = 'd1000000-0000-0000-0000-000000000002'
const user = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'test@example.com',
  fullName: 'Người dùng thử',
  phone: '0901234567',
  status: 'ACTIVE',
  roles: ['CUSTOMER'],
  permissions: ['USER_READ_SELF'],
}
const court = {
  id: '22222222-2222-4222-8222-222222222222',
  ownerId: user.id,
  sportId,
  sportName: 'Cầu lông',
  name: 'Sân thử nghiệm',
  address: '123 Đường Thể Thao',
  city: 'TP Hồ Chí Minh',
  ward: null,
  description: 'Không gian cho trận đấu của bạn.',
  status: 'ACTIVE',
  amenities: ['Bãi giữ xe'],
  rules: 'Mang giày thể thao.',
  images: [],
  coverImageUrl: null,
}
function envelope(data: unknown) {
  return { code: 'SUCCESS', message: 'OK', data, timestamp: '', path: '' }
}
function tokenData(roles = ['CUSTOMER']) {
  return {
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
    tokenType: 'Bearer',
    expiresIn: 900,
    user: { ...user, roles },
  }
}
async function mockApi(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path.endsWith('/auth/logout')) return route.fulfill({ status: 204 })
    if (path.endsWith('/auth/login') || path.endsWith('/auth/refresh')) {
      return route.fulfill({ json: envelope(tokenData()) })
    }
    if (path.endsWith('/users/me')) return route.fulfill({ json: envelope(user) })
    if (path.endsWith('/sports'))
      return route.fulfill({
        json: envelope([
          {
            id: sportId,
            code: 'BADMINTON',
            name: 'Cầu lông',
            description: 'Sân dành cho môn cầu lông',
          },
          {
            id: 'd1000000-0000-0000-0000-000000000001',
            code: 'FOOTBALL',
            name: 'Bóng đá',
            description: 'Sân dành cho môn bóng đá',
          },
        ]),
      })
    if (path.endsWith('/courts'))
      return route.fulfill({
        json: envelope({
          items: [court],
          pagination: {
            page: 0,
            size: 9,
            totalElements: 1,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false,
          },
        }),
      })
    if (path.endsWith('/courts/' + court.id)) return route.fulfill({ json: envelope(court) })
    return route.fulfill({
      status: 404,
      json: { code: 'NOT_FOUND', message: 'Not found', status: 404 },
    })
  })
}

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

test('home, search and detail navigate using backend-shaped responses', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Tìm sân đúng ý/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cầu lông', exact: true })).toBeVisible()
  await page.getByLabel('Tên sân hoặc khu vực', { exact: true }).fill('Sân thử')
  await page.getByRole('button', { name: 'Tìm sân', exact: true }).click()
  await expect(page).toHaveURL(/keyword=/)
  await expect(page.getByRole('heading', { name: 'Sân thử nghiệm', exact: true })).toBeVisible()
  await page.getByRole('heading', { name: 'Sân thử nghiệm', exact: true }).getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Về sân', exact: true })).toBeVisible()
  await expect(page.getByText('Mang giày thể thao.')).toBeVisible()
})

test('login validates, restores session after reload, blocks provider role and logs out', async ({
  page,
}) => {
  await page.goto('/account')
  await expect(page).toHaveURL(/login/)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByText('Email chưa đúng định dạng.')).toBeVisible()
  await expect(page.getByText('Bạn chưa nhập mật khẩu.')).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill('test@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân', exact: true })).toBeVisible()
  await page.goto('/provider')
  await expect(
    page.getByRole('heading', { name: 'Bạn chưa có quyền truy cập.', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Đăng nhập', exact: true })).toBeVisible()
  await page.goto('/account')
  await expect(page).toHaveURL(/login/)
})

test('provider can access owned court list', async ({ page }) => {
  await page.route('**/api/v1/auth/login', (route) =>
    route.fulfill({ json: envelope(tokenData(['PROVIDER'])) }),
  )
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill('test@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.getByRole('link', { name: 'Sân của tôi', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sân của tôi', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Sân thử nghiệm', exact: true })).toBeVisible()
})

test('mobile layout fits and routes to the 404 page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Tìm sân đúng ý/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.goto('/courts')
  await expect(page.getByRole('heading', { name: 'Sân thử nghiệm', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.goto('/does-not-exist')
  await expect(
    page.getByRole('heading', { name: 'Trang này chưa có trên sân.', exact: true }),
  ).toBeVisible()
})

test('API failures show a usable retry state', async ({ page }) => {
  await page.route('**/api/v1/courts?**', (route) =>
    route.fulfill({
      status: 503,
      json: { code: 'UNAVAILABLE', message: 'Dịch vụ đang bảo trì.', status: 503 },
    }),
  )
  await page.goto('/courts')
  await expect(
    page.getByRole('heading', { name: 'Chưa tải được dữ liệu', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Thử lại', exact: true })).toBeVisible()
})

test('filter inputs follow browser history', async ({ page }) => {
  await page.goto('/courts?keyword=First')
  await expect(page.getByLabel('Tên sân hoặc từ khóa')).toHaveValue('First')
  await page.getByLabel('Tên sân hoặc từ khóa').fill('Second')
  await page.getByRole('button', { name: 'Tìm sân', exact: true }).click()
  await expect(page).toHaveURL(/keyword=Second/)
  await page.goBack()
  await expect(page.getByLabel('Tên sân hoặc từ khóa')).toHaveValue('First')
})
