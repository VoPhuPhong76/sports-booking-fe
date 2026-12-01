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
async function expireSharedAccessToken(page: Page) {
  await page.evaluate(() => {
    const key = 'sports-booking.auth-session'
    const stored = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify({ ...stored, accessExpiresAt: Date.now() - 1 }))
  })
}
async function mockApi(page: Page, sharedRefresh = false) {
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (sharedRefresh && path.endsWith('/auth/refresh')) return route.fallback()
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
test('restoring after a service outage keeps the session and returns to the requested account', async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem('sports-booking.refresh-token', 'stored-refresh'),
  )
  let attempts = 0
  await page.route('**/api/v1/auth/refresh', (route) => {
    expect(route.request().postDataJSON()).toEqual({ refreshToken: 'stored-refresh' })
    attempts++
    return attempts === 1
      ? route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: 'Unavailable' } })
      : route.fulfill({ json: envelope(tokenData()) })
  })
  await page.goto('/account')
  await expect(
    page.getByRole('heading', { name: 'Chưa thể khôi phục phiên đăng nhập' }),
  ).toBeVisible()
  await expect(page).toHaveURL(/\/account$/)
  expect(await page.evaluate(() => sessionStorage.getItem('sports-booking.refresh-token'))).toBe(
    'stored-refresh',
  )
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  expect(attempts).toBe(2)
})
test('unknown routes preserve login through reload and a temporary restore failure', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  await page.goto('/does-not-exist/nested?test=1')
  await expect(page.getByRole('heading', { name: 'Trang này chưa có trên sân.' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible()
  let release!: () => void
  const waiting = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/v1/auth/refresh', async (route) => {
    await waiting
    await route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } })
  })
  await expireSharedAccessToken(page)
  await page.reload()
  await expect(page.getByText('Đang khôi phục phiên…', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Đăng nhập/ })).toHaveCount(0)
  release()
  await expect(page.getByRole('button', { name: 'Thử lại phiên đăng nhập' })).toBeVisible()
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('sports-booking.auth-session') || 'null')?.refreshToken,
    ),
  ).toBe('test-refresh')
  await page.unroute('**/api/v1/auth/refresh')
  await page.getByRole('button', { name: 'Thử lại phiên đăng nhập' }).click()
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible()
  await expect(page).toHaveURL(/does-not-exist\/nested\?test=1$/)
  await page.getByRole('link', { name: 'Hồ sơ cá nhân', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
})

test('a new tab and reload reuse a fresh shared access token', async ({ page, context }) => {
  let attempts = 0
  await context.route('**/api/v1/auth/refresh', (route) => {
    attempts++
    return route.abort('failed')
  })
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  const second = await context.newPage()
  await mockApi(second, true)
  await second.goto('/account')
  await expect(second.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  await second.reload()
  await expect(second.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  expect(attempts).toBe(0)
})

test('shares login, serializes rotating refresh tokens and synchronizes logout across tabs', async ({
  page,
  context,
}) => {
  let currentRefresh = 'test-refresh'
  let rotations = 0
  await context.route('**/api/v1/auth/refresh', async (route) => {
    const supplied = route.request().postDataJSON().refreshToken
    if (supplied !== currentRefresh) {
      return route.fulfill({ status: 401, json: { code: 'REFRESH_TOKEN_REUSED' } })
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
    currentRefresh = `refresh-${++rotations}`
    return route.fulfill({
      json: envelope({
        ...tokenData(),
        accessToken: `access-${rotations}`,
        refreshToken: currentRefresh,
      }),
    })
  })
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  await expireSharedAccessToken(page)
  const second = await context.newPage()
  const third = await context.newPage()
  for (const tab of [second, third]) {
    await mockApi(tab, true)
  }
  await Promise.all([second.goto('/account'), third.goto('/account')])
  for (const tab of [second, third]) {
    await expect(tab.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  }
  expect(rotations).toBe(1)
  await second.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  for (const tab of [page, third]) {
    await expect(tab.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible()
  }
  await third.reload()
  await expect(third.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible()
})

test('cookie auth shares login with an open tab without persisting credentials', async ({
  page,
  context,
}) => {
  let cookie = ''
  let sequence = 0
  const attach = async (tab: Page) => {
    await mockApi(tab)
    await tab.route('**/api/v1/auth/login', async (route) => {
      expect(route.request().headers()['x-auth-transport']).toBe('cookie')
      cookie = `secret-${++sequence}`
      await route.fulfill({
        headers: {
          'set-cookie': `sports_refresh=${cookie}; HttpOnly; Path=/api/v1/auth; SameSite=Lax`,
        },
        json: envelope({
          ...tokenData(),
          accessToken: `private-access-${sequence}`,
          refreshToken: '__cookie__',
        }),
      })
    })
    await tab.route('**/api/v1/auth/refresh', async (route) => {
      expect(route.request().postDataJSON().refreshToken).toBe('__cookie__')
      expect(route.request().headers().cookie).toContain(`sports_refresh=${cookie}`)
      expect(route.request().headers()['idempotency-key']).toBeTruthy()
      cookie = `secret-${++sequence}`
      await route.fulfill({
        headers: {
          'set-cookie': `sports_refresh=${cookie}; HttpOnly; Path=/api/v1/auth; SameSite=Lax`,
        },
        json: envelope({
          ...tokenData(),
          accessToken: `private-access-${sequence}`,
          refreshToken: '__cookie__',
        }),
      })
    })
  }
  const second = await context.newPage()
  await attach(page)
  await attach(second)
  await second.goto('/')
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  await expect(second.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible()
  for (const tab of [page, second]) {
    const stored = await tab.evaluate(() => JSON.stringify(localStorage))
    expect(stored).not.toContain('private-access-')
    expect(stored).not.toContain('secret-')
    expect(await tab.evaluate(() => document.cookie)).not.toContain('sports_refresh')
  }
  expect((await context.cookies()).find((item) => item.name === 'sports_refresh')?.httpOnly).toBe(
    true,
  )
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  await second.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible()
})

test('recommendations apply the selected sport, time range and budget independently of search', async ({
  page,
}) => {
  await page.route('**/api/v1/recommendations/courts?*', (route) => {
    const params = new URL(route.request().url()).searchParams
    const match = params.has('date')
      ? {
          date: params.get('date'),
          startTime: params.get('startTime'),
          endTime: params.get('endTime'),
          totalPrice: 100000,
          currency: 'VND',
        }
      : null
    const suggestedCourt = { ...court, name: 'Sân được gợi ý' }
    return route.fulfill({
      json: envelope([{ court: suggestedCourt, match, personalized: false }]),
    })
  })

  await page.goto('/courts?sportId=' + sportId)
  const section = page.getByRole('region', { name: 'Sân gợi ý cho bạn' })
  await expect(section.getByRole('heading', { name: 'Sân được gợi ý' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sân thử nghiệm', exact: true })).toBeVisible()

  await section.getByLabel('Ngày chơi').fill('2030-06-02')
  await section.getByLabel('Từ giờ').fill('09:00')
  await section.getByLabel('Đến giờ').fill('10:00')
  await section.getByLabel('Tổng giá tối đa (đ)').fill('100000')
  const response = page.waitForResponse((item) => item.url().includes('date=2030-06-02'))
  await section.getByRole('button', { name: 'Cập nhật gợi ý' }).click()
  const url = new URL((await response).url())
  expect(Object.fromEntries(url.searchParams)).toEqual({
    sportId,
    date: '2030-06-02',
    startTime: '09:00',
    endTime: '10:00',
    maxPrice: '100000',
  })
  await expect(section.getByText(/09:00–10:00/)).toBeVisible()
})
