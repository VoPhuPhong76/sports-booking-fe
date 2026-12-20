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
  location: { latitude: 10.7769, longitude: 106.7009 },
  cardDetails: {
    date: '2026-12-09',
    openingTime: '06:00:00',
    closingTime: '22:00:00',
    minPricePerHour: 120000,
    maxPricePerHour: 180000,
  },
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
    expect(url.origin).not.toBe(new URL(page.url()).origin)
    const path = url.pathname
    if (sharedRefresh && path.endsWith('/auth/refresh')) return route.fallback()
    if (path.endsWith('/auth/logout')) return route.fulfill({ status: 204 })
    if (path.endsWith('/auth/login') || path.endsWith('/auth/refresh')) {
      expect(route.request().headers()['authorization']).toBeUndefined()
      expect(route.request().headers()['x-auth-transport']).toBeUndefined()
      expect(route.request().headers()['idempotency-key']).toBeUndefined()
      return route.fulfill({ json: envelope(tokenData()) })
    }
    if (path.endsWith('/users/me')) return route.fulfill({ json: envelope(user) })
    if (path.endsWith('/courts/cities'))
      return route.fulfill({ json: envelope(['Hà Nội', 'Hồ Chí Minh']) })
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
  await page.getByLabel('Tên sân hoặc khu vực', { exact: true }).fill('san thu')
  await page.getByLabel('Thành phố', { exact: true }).selectOption('Hồ Chí Minh')
  await page.getByLabel('Môn thể thao', { exact: true }).selectOption('BADMINTON')
  await page.getByRole('button', { name: 'Tìm sân', exact: true }).click()
  await expect(page).toHaveURL(/keyword=san\+thu&city=.*&sportCode=BADMINTON/)
  await page.reload()
  await expect(page.getByLabel('Thành phố', { exact: true })).toHaveValue('Hồ Chí Minh')
  await page.getByRole('button', { name: 'Bỏ lọc Cầu lông' }).click()
  await expect(page).not.toHaveURL(/sportCode=/)
  await expect(page.getByLabel('Thành phố', { exact: true })).toHaveValue('Hồ Chí Minh')
  await expect(page.getByRole('heading', { name: 'Sân thử nghiệm', exact: true })).toBeVisible()
  await expect(page.getByText('06:00 – 22:00')).toBeVisible()
  await expect(page.getByText(/120\.000.*\/giờ/)).toBeVisible()
  await page.getByRole('heading', { name: 'Sân thử nghiệm', exact: true }).getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Về sân', exact: true })).toBeVisible()
  await expect(page.getByText('Mang giày thể thao.')).toBeVisible()
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.getByRole('button', { name: 'Xem bản đồ' }).click()
  await expect(page.getByRole('region', { name: 'Bản đồ OpenStreetMap' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'OpenStreetMap', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Mở OpenStreetMap' })).toHaveAttribute(
    'href',
    /mlat=10\.7769/,
  )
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
  await expect(page.getByRole('table').getByText(court.name, { exact: true })).toBeVisible()
})

test('provider pins a court on the map and the saved pin survives reload', async ({ page }) => {
  let owned = { ...court, location: null as typeof court.location | null, version: 0 }
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.route('**/api/v1/auth/login', (route) =>
    route.fulfill({ json: envelope(tokenData(['PROVIDER'])) }),
  )
  await page.route('**/api/v1/provider/courts/' + court.id, (route) =>
    route.fulfill({ json: envelope(owned) }),
  )
  await page.route('**/api/v1/courts/' + court.id, (route) => {
    const draft = route.request().postDataJSON()
    expect(draft.version).toBe(owned.version)
    expect(draft.location.latitude).toBeCloseTo(10.7769, 3)
    expect(draft.location.longitude).toBeCloseTo(106.7009, 3)
    owned = { ...owned, version: owned.version + 1, location: draft.location }
    return route.fulfill({ json: envelope(owned) })
  })
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill('test@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).not.toHaveURL(/\/login/)
  await page.goto('/provider/courts/' + court.id + '/edit')
  await page.getByRole('button', { name: 'Ghim vị trí trên bản đồ' }).click()
  await page.getByRole('button', { name: 'Ghim tại tâm bản đồ' }).click()
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
  await expect(page.getByText('Đã cập nhật thông tin sân')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Đổi vị trí ghim' })).toBeVisible()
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
  await page.goForward()
  await expect(page.getByLabel('Tên sân hoặc từ khóa')).toHaveValue('Second')
})

test('filters keep input identity, focus and previous results while fetching', async ({ page }) => {
  let release: (() => void) | undefined
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  let requested = false
  await page.route('**/api/v1/courts?**', async (route) => {
    const keyword = new URL(route.request().url()).searchParams.get('keyword')
    if (keyword !== 'Second') return route.fallback()
    requested = true
    await pending
    return route.fulfill({
      json: envelope({
        items: [{ ...court, name: 'Kết quả mới' }],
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
  })
  await page.goto('/courts?keyword=First')
  const keyword = page.getByLabel('Tên sân hoặc từ khóa', { exact: true })
  const input = await keyword.elementHandle()
  const results = page.getByRole('region', { name: 'Kết quả tìm sân', exact: true })
  await expect(page.getByRole('heading', { name: court.name, exact: true })).toBeVisible()
  const initialHeight = (await results.boundingBox())!.height
  await keyword.fill('Second')
  await keyword.press('Enter')
  await expect.poll(() => requested).toBe(true)
  await expect(results.getByRole('status')).toContainText('Đang hiển thị kết quả trước đó')
  await expect(keyword).toBeFocused()
  expect(await input!.evaluate((element) => element.isConnected)).toBe(true)
  await expect(page.getByRole('heading', { name: court.name, exact: true })).toBeVisible()
  expect((await results.boundingBox())!.height).toBeCloseTo(initialHeight, 0)
  await expect(results.locator('.results-skeleton')).toHaveCount(0)
  release!()
  await expect(page.getByRole('heading', { name: 'Kết quả mới', exact: true })).toBeVisible()
  await expect(keyword).toBeFocused()
  await expect(results.getByRole('status')).toBeEmpty()
  expect(await input!.evaluate((element) => element.isConnected)).toBe(true)
  await page.goBack()
  await expect(keyword).toHaveValue('First')
  await page.goForward()
  await expect(keyword).toHaveValue('Second')
})

test('pagination keeps unsaved filter drafts and presents the loaded page while pending', async ({
  page,
}) => {
  let release: (() => void) | undefined
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/v1/courts?**', async (route) => {
    const current = Number(new URL(route.request().url()).searchParams.get('page') || 0)
    if (current === 1) await pending
    return route.fulfill({
      json: envelope({
        items: [{ ...court, name: current ? 'Sân trang hai' : court.name }],
        pagination: {
          page: current,
          size: 9,
          totalElements: 10,
          totalPages: 2,
          hasNext: current === 0,
          hasPrevious: current > 0,
        },
      }),
    })
  })
  await page.goto('/courts?keyword=First')
  const keyword = page.getByLabel('Tên sân hoặc từ khóa', { exact: true })
  await expect(page.getByRole('heading', { name: court.name, exact: true })).toBeVisible()
  await keyword.fill('Chưa áp dụng')
  const next = page.getByRole('button', { name: 'Trang sau', exact: true })
  await next.click()
  await expect(page).toHaveURL(/page=1/)
  await expect(keyword).toHaveValue('Chưa áp dụng')
  await expect(next).toBeDisabled()
  await expect(page.getByText('Trang 1 / 2', { exact: true })).toBeVisible()
  release!()
  await expect(page.getByRole('heading', { name: 'Sân trang hai', exact: true })).toBeVisible()
  await expect(keyword).toHaveValue('Chưa áp dụng')
  await expect(page.getByText('Trang 2 / 2', { exact: true })).toBeVisible()
  await page.goBack()
  await expect(keyword).toHaveValue('Chưa áp dụng')
})
test('a failed refresh requires a new login instead of replaying the old token', async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem('sports-booking.refresh-token', 'stored-refresh'),
  )
  let attempts = 0
  await page.route('**/api/v1/auth/refresh', (route) => {
    expect(route.request().postDataJSON()).toEqual({ refreshToken: 'stored-refresh' })
    attempts++
    return route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: 'Unavailable' } })
  })
  await page.goto('/account')
  await expect(page).toHaveURL(/\/login$/)
  expect(await page.evaluate(() => sessionStorage.getItem('sports-booking.refresh-token'))).toBe(
    null,
  )
  await page.reload()
  expect(attempts).toBe(1)
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  expect(attempts).toBe(1)
})
test('unknown routes remain usable after an uncertain refresh signs out', async ({ page }) => {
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
  await expect(page.locator('.page-loading-overlay').getByRole('status')).toHaveText('Đang tải…')
  await expect(page.getByRole('link', { name: /^Đăng nhập/ })).toHaveCount(0)
  release()
  await expect(page.getByRole('link', { name: 'Đăng nhập', exact: true })).toBeVisible()
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('sports-booking.auth-session') || 'null')?.refreshToken,
    ),
  ).toBeUndefined()
  await expect(page).toHaveURL(/does-not-exist\/nested\?test=1$/)
  await expect(page.getByRole('heading', { name: 'Trang này chưa có trên sân.' })).toBeVisible()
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

test('a lost refresh response signs out all tabs without reusing the token after reload', async ({
  page,
  context,
}) => {
  let attempts = 0
  await page.unroute('**/api/v1/**')
  await mockApi(page, true)
  await context.route('**/api/v1/auth/refresh', async (route) => {
    attempts++
    expect(route.request().postDataJSON()).toEqual({ refreshToken: 'test-refresh' })
    expect(route.request().headers()['authorization']).toBeUndefined()
    expect(route.request().headers()['x-auth-transport']).toBeUndefined()
    expect(route.request().headers()['idempotency-key']).toBeUndefined()
    await route.abort('failed')
  })
  const second = await context.newPage()
  await mockApi(second, true)
  await second.goto('/')
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Thông tin cá nhân' })).toBeVisible()
  await expect(second.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible()
  const stale = await page.evaluate(() => localStorage.getItem('sports-booking.auth-session')!)
  await expireSharedAccessToken(page)
  await page.reload()
  await expect(page).toHaveURL(/\/login$/)
  await expect(second.getByRole('link', { name: 'Đăng nhập', exact: true })).toBeVisible()
  // Even a stale persisted snapshot after a crash cannot replay the consumed token.
  await page.evaluate((value) => {
    const tokens = JSON.parse(value)
    localStorage.setItem(
      'sports-booking.auth-session',
      JSON.stringify({ ...tokens, accessExpiresAt: 0 }),
    )
  }, stale)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Chào mừng trở lại', exact: true })).toBeVisible()
  expect(attempts).toBe(1)
})

test('recommendations apply the selected sport, time range and budget independently of search', async ({
  page,
}) => {
  let booked = false
  await page.route('**/api/v1/recommendations/courts?*', (route) => {
    const params = new URL(route.request().url()).searchParams
    if (booked && params.has('date')) return route.fulfill({ json: envelope([]) })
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
      json: envelope([
        { court: suggestedCourt, match, personalized: false, averageStars: 4.6, reviewCount: 12 },
      ]),
    })
  })

  await page.goto('/courts?keyword=san&sportId=' + sportId)
  const section = page.getByRole('region', { name: 'Sân gợi ý cho bạn' })
  await expect(section.getByText(/4.6 · 12 đánh giá/)).toBeVisible()
  await expect(section.getByRole('heading', { name: 'Sân được gợi ý' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sân thử nghiệm', exact: true })).toBeVisible()

  await section.getByLabel('Ngày chơi').fill('2030-06-02')
  await section.getByLabel('Từ giờ').fill('09:00')
  await section.getByLabel('Đến giờ').fill('10:00')
  await section.getByLabel('Tổng giá tối đa (đ)').fill('100.000')
  const response = page.waitForResponse((item) => item.url().includes('date=2030-06-02'))
  await section.getByRole('button', { name: 'Cập nhật gợi ý' }).click()
  const url = new URL((await response).url())
  expect(Object.fromEntries(url.searchParams)).toEqual({
    keyword: 'san',
    sportId,
    date: '2030-06-02',
    startTime: '09:00',
    endTime: '10:00',
    maxPrice: '100000',
  })
  await expect(section.getByText(/09:00–10:00/)).toBeVisible()
  await expect(section.getByText('Trong ngân sách')).toBeVisible()
  booked = true
  await section.getByRole('button', { name: 'Cập nhật gợi ý' }).click()
  await expect(section.getByText(/Chưa có sân phù hợp/)).toBeVisible()
  await expect(section.getByText(/09:00–10:00/)).toHaveCount(0)
  await section.getByRole('button', { name: 'Xóa lịch đã chọn' }).click()
  await expect(section.getByLabel('Ngày chơi')).toHaveValue('')
  await expect(section.getByLabel('Từ giờ')).toBeDisabled()
  await expect(section.getByText(/09:00–10:00/)).toHaveCount(0)
})
