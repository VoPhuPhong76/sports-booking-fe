import { expect, test, type Page } from '@playwright/test'

type HoldRequest = {
  courtId: string
  slots: { date: string; startTime: string; endTime: string }[]
}

const courtId = '22222222-2222-4222-8222-222222222222'
const bookingId = '33333333-3333-4333-8333-333333333333'
const user = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'test@example.com',
  fullName: 'Nguyễn Minh Anh',
  phone: null,
  status: 'ACTIVE',
  roles: ['CUSTOMER'],
  permissions: [],
}
const court = {
  id: courtId,
  ownerId: 'owner-id',
  sportId: 'sport-id',
  sportName: 'Cầu lông',
  name: 'Sân cầu lông An Phú',
  address: '123 Đường Thể Thao',
  city: 'TP Hồ Chí Minh',
  ward: 'An Phú',
  description: 'Không gian thoáng đãng cho những trận cầu cùng bạn bè.',
  status: 'ACTIVE',
  amenities: ['Bãi giữ xe', 'Phòng thay đồ', 'Nước uống'],
  rules: 'Mang giày thể thao. Đến trước giờ chơi 10 phút.',
  images: [],
  coverImageUrl: null,
}
const slots = [
  {
    startTime: '07:00:00',
    endTime: '08:00:00',
    totalPrice: 80000,
    priceConfigured: true,
    closed: false,
  },
  {
    startTime: '08:00:00',
    endTime: '09:00:00',
    totalPrice: 100000,
    priceConfigured: true,
    closed: false,
  },
  {
    startTime: '09:00:00',
    endTime: '10:00:00',
    totalPrice: 120000,
    priceConfigured: true,
    closed: false,
  },
  {
    startTime: '10:00:00',
    endTime: '11:00:00',
    totalPrice: 120000,
    priceConfigured: true,
    closed: true,
  },
  {
    startTime: '11:00:00',
    endTime: '12:00:00',
    totalPrice: null,
    priceConfigured: false,
    closed: false,
  },
].map((slot) => ({
  ...slot,
  available: !slot.closed && slot.priceConfigured,
  unavailableReason: slot.closed ? 'CLOSED' : slot.priceConfigured ? null : 'PRICE_NOT_CONFIGURED',
}))
const held = {
  id: bookingId,
  bookingCode: 'BK-ANPHU-20261105',
  customerId: user.id,
  totalAmount: 210000,
  currency: 'VND',
  status: 'HELD',
  holdExpiresAt: '2026-11-05T00:40:00Z',
  confirmedAt: null,
  cancelledBy: null,
  cancelledAt: null,
  cancellationReason: null,
  completedAt: null,
  version: 0,
  createdAt: '2026-11-05T00:30:00Z',
  slots: [
    {
      id: 'slot-a',
      courtId,
      startAt: '2026-11-06T01:00:00Z',
      endAt: '2026-11-06T02:00:00Z',
      priceAmount: 100000,
      currency: 'VND',
      status: 'HELD',
      version: 0,
    },
    {
      id: 'slot-b',
      courtId,
      startAt: '2026-11-06T02:00:00Z',
      endAt: '2026-11-06T03:00:00Z',
      priceAmount: 110000,
      currency: 'VND',
      status: 'HELD',
      version: 0,
    },
  ],
}
const envelope = (data: unknown) => ({
  code: 'SUCCESS',
  message: 'OK',
  data,
  timestamp: '',
  path: '',
})
const slotButton = (page: Page, start: string) =>
  page.getByRole('button', { name: new RegExp('^' + start + ' –') })

async function mockApi(
  page: Page,
  options: {
    authenticated?: boolean
    roles?: string[]
    retry?: boolean
    conflict?: boolean
    paymentError?: boolean
    expired?: boolean
    manySlots?: boolean
  } = {},
) {
  await page.clock.setFixedTime(new Date('2026-11-05T00:30:00Z'))
  if (options.authenticated)
    await page.addInitScript(() =>
      sessionStorage.setItem('sports-booking.refresh-token', 'test-refresh'),
    )
  const posts: { key: string | undefined; request: HoldRequest }[] = []
  const availabilityCalls: string[] = []
  const tokens = {
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
    tokenType: 'Bearer',
    expiresIn: 900,
    user: { ...user, roles: options.roles || user.roles },
  }
  const current = options.expired
    ? { ...held, status: 'PENDING_PAYMENT' as const, holdExpiresAt: '2026-11-05T00:20:00Z' }
    : held
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname.endsWith('/auth/login') || url.pathname.endsWith('/auth/refresh'))
      return route.fulfill({ json: envelope(tokens) })
    if (url.pathname === `/api/v1/courts/${courtId}`)
      return route.fulfill({ json: envelope(court) })
    if (url.pathname === `/api/v1/courts/${courtId}/availability`) {
      expect(request.headers().authorization).toBeUndefined()
      const date = url.searchParams.get('date') || ''
      availabilityCalls.push(date)
      const manySlots = Array.from({ length: 21 }, (_, index) => {
        const minutes = 8 * 60 + index * 30
        const time = (value: number) =>
          `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}:00`
        return {
          startTime: time(minutes),
          endTime: time(minutes + 30),
          totalPrice: 50000,
          priceConfigured: true,
          closed: false,
          available: true,
          unavailableReason: null,
        }
      })
      return route.fulfill({
        json: envelope({
          courtId,
          date,
          currency: 'VND',
          slots: date === '2026-11-07' ? [] : options.manySlots ? manySlots : slots,
        }),
      })
    }
    if (url.pathname === '/api/v1/bookings' && request.method() === 'POST') {
      posts.push({ key: request.headers()['idempotency-key'], request: request.postDataJSON() })
      expect(request.headers().authorization).toBe('Bearer test-access')
      if (posts.length === 1 && (options.retry || options.conflict))
        return route.fulfill({
          status: options.retry ? 503 : 409,
          json: {
            code: options.retry ? 'UNAVAILABLE' : 'BOOKING_SLOT_UNAVAILABLE',
            message: 'Try again',
            status: options.retry ? 503 : 409,
          },
        })
      return route.fulfill({ status: 201, json: envelope(current) })
    }
    if (url.pathname === '/api/v1/bookings/me') {
      const items = Array.from({ length: 21 }, (_, index) => ({
        ...held,
        id: index === 0 ? bookingId : `booking-${index}`,
        bookingCode: index === 0 ? held.bookingCode : `BK-ANPHU-${String(index).padStart(4, '0')}`,
        status: index % 2 ? 'CONFIRMED' : 'HELD',
      })).filter(
        (item) =>
          (!url.searchParams.get('status') || item.status === url.searchParams.get('status')) &&
          (!url.searchParams.get('date') || url.searchParams.get('date') === '2026-11-06'),
      )
      const pageIndex = Number(url.searchParams.get('page') || 0)
      return route.fulfill({
        json: envelope({
          items: items.slice(pageIndex * 20, (pageIndex + 1) * 20),
          pagination: {
            page: pageIndex,
            size: 20,
            totalElements: items.length,
            totalPages: Math.ceil(items.length / 20),
            hasNext: (pageIndex + 1) * 20 < items.length,
            hasPrevious: pageIndex > 0,
          },
        }),
      })
    }
    if (url.pathname === `/api/v1/bookings/${bookingId}`)
      return route.fulfill({ json: envelope(current) })
    if (url.pathname === `/api/v1/bookings/${bookingId}/payments`) {
      if (options.paymentError)
        return route.fulfill({
          status: 503,
          json: { code: 'UNAVAILABLE', message: 'Thanh toán đang bảo trì.', status: 503 },
        })
      return route.fulfill({ json: envelope([]) })
    }
    return route.fulfill({
      status: 404,
      json: { code: 'BOOKING_NOT_FOUND', message: 'Không tìm thấy lượt đặt sân.', status: 404 },
    })
  })
  return { posts, availabilityCalls }
}

for (const width of [1280, 390]) {
  test(`slot selection and date changes preserve scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await mockApi(page, { manySlots: true })
    await page.goto(`/courts/${courtId}?date=2026-11-06`)
    const slot = slotButton(page, '16:00')
    await expect(slot).toBeEnabled()
    await slot.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    const slotScroll = await page.evaluate(() => window.scrollY)
    expect(slotScroll).toBeGreaterThan(150)

    await slot.click()
    await expect(slot).toHaveAttribute('aria-pressed', 'true')
    await expect(slot).toBeFocused()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(slotScroll, 0)
    await slot.click()
    await expect(slot).toHaveAttribute('aria-pressed', 'false')
    await expect(slot).toBeFocused()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(slotScroll, 0)

    const date = page.getByLabel('Ngày chơi', { exact: true })
    // Center alignment can leave only 69px of scroll on CI with the sticky header.
    // Start below the header so this exercises preservation from a scrolled page.
    await date.evaluate((element) => element.scrollIntoView({ block: 'start' }))
    await expect(date).toBeInViewport()
    const dateScroll = await page.evaluate(() => window.scrollY)
    expect(dateScroll).toBeGreaterThan(100)
    await date.fill('2026-11-08')
    await expect(slot).toBeEnabled()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(dateScroll, 0)
    await page.goBack()
    await expect(date).toHaveValue('2026-11-06')
    await expect(slot).toBeEnabled()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(dateScroll, 0)

    await page.getByRole('main').getByRole('link', { name: 'Danh sách sân', exact: true }).click()
    await expect(page).toHaveURL('/courts')
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  })
}

test('changing dates reserves schedule height and prevents using the old slots while loading', async ({
  page,
}) => {
  await mockApi(page, { manySlots: true })
  let release: (() => void) | undefined
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(`**/api/v1/courts/${courtId}/availability?**`, async (route) => {
    const date = new URL(route.request().url()).searchParams.get('date')
    if (date !== '2026-11-08') return route.fallback()
    await pending
    return route.fulfill({ json: envelope({ courtId, date, currency: 'VND', slots }) })
  })
  await page.goto(`/courts/${courtId}?date=2026-11-06`)
  await slotButton(page, '16:00').click()
  const region = page.getByRole('region', { name: 'Lịch khung giờ', exact: true })
  const previousHeight = (await region.boundingBox())!.height
  const date = page.getByLabel('Ngày chơi', { exact: true })
  await date.fill('2026-11-08')
  await expect(region.locator('.skeleton-slots')).toBeVisible()
  await expect(region.getByRole('button')).toHaveCount(0)
  await expect(date).toBeFocused()
  await expect(
    page.getByRole('button', { name: 'Đăng nhập để đặt sân', exact: true }),
  ).toBeDisabled()
  expect((await region.boundingBox())!.height).toBeGreaterThanOrEqual(previousHeight)
  await expect(page.getByText('Đã chọn 0 khung giờ', { exact: true })).toBeVisible()
  release!()
  await expect(slotButton(page, '08:00')).toBeEnabled()
  await expect(region.locator('.results-skeleton')).toHaveCount(0)
  await expect(slotButton(page, '08:00')).toHaveAttribute('aria-pressed', 'false')
})

test('selection survives login and creates a hold before opening its detail', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(`/courts/${courtId}?date=2026-11-06`)
  await slotButton(page, '08:00').click()
  await slotButton(page, '09:00').click()
  await expect(page.getByText('Đã chọn 2 khung giờ', { exact: true })).toBeVisible()
  await expect(page.locator('.booking-total')).toContainText('220.000')
  await page.getByRole('button', { name: 'Đăng nhập để đặt sân', exact: true }).click()
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByText('Đã chọn 2 khung giờ', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Đặt sân', exact: true }).click()
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
  await expect(page.getByRole('heading', { name: 'Chi tiết đặt sân', exact: true })).toBeVisible()
  await expect(page.locator('.booking-total')).toContainText('210.000')
  await expect(page.getByText('Lượt đặt sân này chưa có giao dịch thanh toán.')).toBeVisible()
  expect(api.posts).toHaveLength(1)
  expect(api.posts[0].key).toMatch(/^[0-9a-f-]{36}$/)
  expect(api.posts[0].request).toEqual({
    courtId,
    slots: [
      { date: '2026-11-06', startTime: '08:00:00', endTime: '09:00:00' },
      { date: '2026-11-06', startTime: '09:00:00', endTime: '10:00:00' },
    ],
  })
  await page.reload()
  await expect(page.getByText(held.bookingCode, { exact: true })).toBeVisible()
})

test('availability disables occupied slots and excludes them from restored URL selections', async ({
  page,
}) => {
  await mockApi(page)
  await page.route(`**/api/v1/courts/${courtId}/availability?**`, (route) =>
    route.fulfill({
      json: envelope({
        courtId,
        date: '2026-11-06',
        currency: 'VND',
        slots: slots.map((slot, index) => ({
          ...slot,
          available: index === 3,
          closed: false,
          priceConfigured: true,
          totalPrice: 100000,
          unavailableReason: ['BOOKED', 'HELD', 'PENDING_PAYMENT', null, 'PAST'][index],
        })),
      }),
    }),
  )
  await page.goto(`/courts/${courtId}?date=2026-11-06&slots=08:00:00-09:00:00`)
  for (const [start, message] of [
    ['07:00', 'Đã được đặt'],
    ['08:00', 'Đang được giữ chỗ'],
    ['09:00', 'Đang chờ thanh toán'],
    ['11:00', 'Đã qua giờ bắt đầu'],
  ]) {
    await expect(slotButton(page, start)).toBeDisabled()
    await expect(slotButton(page, start)).toContainText(message)
  }
  await expect(page.getByText('Đã chọn 0 khung giờ', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Đăng nhập để đặt sân', exact: true }),
  ).toBeDisabled()
  await slotButton(page, '10:00').click()
  await expect(page.getByText('Đã chọn 1 khung giờ', { exact: true })).toBeVisible()
})

test('refreshing availability removes a selected slot when it becomes booked', async ({ page }) => {
  await mockApi(page)
  let booked = false
  await page.route(`**/api/v1/courts/${courtId}/availability?**`, (route) =>
    route.fulfill({
      json: envelope({
        courtId,
        date: '2026-11-06',
        currency: 'VND',
        slots: slots.map((slot) =>
          slot.startTime === '08:00:00' && booked
            ? { ...slot, available: false, unavailableReason: 'BOOKED' }
            : slot,
        ),
      }),
    }),
  )
  await page.goto(`/courts/${courtId}?date=2026-11-06`)
  await slotButton(page, '08:00').click()
  await expect(page.getByText('Đã chọn 1 khung giờ', { exact: true })).toBeVisible()
  booked = true
  await page.evaluate(() => {
    window.dispatchEvent(new Event('offline'))
    window.dispatchEvent(new Event('online'))
  })
  await expect(slotButton(page, '08:00')).toBeDisabled()
  await expect(slotButton(page, '08:00')).toContainText('Đã được đặt')
  await expect(page.getByText('Đã chọn 0 khung giờ', { exact: true })).toBeVisible()
  await expect(page.locator('.booking-total')).toContainText('0')
  await expect(
    page.getByRole('button', { name: 'Đăng nhập để đặt sân', exact: true }),
  ).toBeDisabled()
})

test('date changes reset selection, disable past/closed/unpriced slots and show empty days', async ({
  page,
}) => {
  await mockApi(page)
  await page.goto(`/courts/${courtId}`)
  await expect(slotButton(page, '07:00')).toBeDisabled()
  await expect(slotButton(page, '10:00')).toBeDisabled()
  await expect(slotButton(page, '11:00')).toBeDisabled()
  await slotButton(page, '08:00').click()
  await page.getByLabel('Ngày chơi', { exact: true }).fill('2026-11-06')
  await expect(slotButton(page, '07:00')).toBeEnabled()
  await expect(page.getByText('Đã chọn 0 khung giờ', { exact: true })).toBeVisible()
  await page.getByLabel('Ngày chơi', { exact: true }).fill('2026-11-07')
  await expect(page.getByRole('heading', { name: 'Chưa có lịch cho ngày này' })).toBeVisible()
})

test('retry after an uncertain result and reload keeps the same idempotency key', async ({
  page,
}) => {
  const api = await mockApi(page, { authenticated: true, retry: true })
  await page.goto(`/courts/${courtId}?date=2026-11-06`)
  await slotButton(page, '08:00').click()
  await page.getByRole('button', { name: 'Đặt sân', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Thử lại giữ chỗ' })).toBeVisible()
  await expect(page.getByLabel('Ngày chơi', { exact: true })).toBeDisabled()
  await page.reload()
  await expect(slotButton(page, '08:00')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Đặt sân', exact: true }).click()
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
  expect(api.posts).toHaveLength(2)
  expect(api.posts[1]).toEqual(api.posts[0])
})

test('conflicting slots clear selection and require a fresh choice', async ({ page }) => {
  const api = await mockApi(page, { authenticated: true, conflict: true })
  await page.goto(`/courts/${courtId}?date=2026-11-06`)
  await slotButton(page, '08:00').click()
  await page.getByRole('button', { name: 'Đặt sân', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('không còn đặt được')
  await expect(page.getByText('Đã chọn 0 khung giờ', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đặt sân', exact: true })).toBeDisabled()
  await slotButton(page, '09:00').click()
  await page.getByRole('button', { name: 'Đặt sân', exact: true }).click()
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
  expect(api.posts[1].key).not.toBe(api.posts[0].key)
  expect(api.availabilityCalls.length).toBeGreaterThan(1)
})

test('booking list filters, pagination and browser history stay in sync', async ({ page }) => {
  await mockApi(page, { authenticated: true })
  await page.goto('/bookings')
  await expect(page.locator('.booking-card')).toHaveCount(20)
  await page.getByRole('button', { name: 'Trang sau', exact: true }).click()
  await expect(page).toHaveURL(/page=1/)
  await expect(page.locator('.booking-card')).toHaveCount(1)
  await page.getByLabel('Trạng thái', { exact: true }).selectOption('CONFIRMED')
  await page.getByLabel('Ngày chơi', { exact: true }).fill('2026-11-06')
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click()
  await expect(page).toHaveURL(/status=CONFIRMED/)
  expect(new URL(page.url()).searchParams.has('page')).toBe(false)
  await expect(page.locator('.booking-card')).toHaveCount(10)
  await page.getByLabel('Ngày chơi', { exact: true }).fill('2026-11-07')
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Chưa có lịch đặt phù hợp' })).toBeVisible()
  await page.goBack()
  await expect(page.getByLabel('Ngày chơi', { exact: true })).toHaveValue('2026-11-06')
  await expect(page.locator('.booking-card')).toHaveCount(10)
})

test('provider cannot create a customer hold or open the customer history', async ({ page }) => {
  const api = await mockApi(page, { authenticated: true, roles: ['PROVIDER'] })
  await page.goto(`/courts/${courtId}?date=2026-11-06`)
  await slotButton(page, '08:00').click()
  await expect(page.getByRole('button', { name: 'Đặt sân', exact: true })).toBeDisabled()
  expect(api.posts).toHaveLength(0)
  await page.goto('/bookings')
  await expect(page).toHaveURL('/403')
})

test('booking detail remains usable when payments fail and inaccessible bookings show 404', async ({
  page,
}) => {
  await mockApi(page, { authenticated: true, paymentError: true })
  await page.goto(`/bookings/${bookingId}`)
  await expect(
    page.getByRole('heading', { name: 'Sân cầu lông An Phú', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Chưa tải được thanh toán', exact: true }),
  ).toBeVisible()
  await expect(page.locator('.booking-total')).toContainText('210.000')
  await page.goto('/bookings/inaccessible')
  await expect(
    page.getByRole('heading', { name: 'Không tìm thấy lượt đặt sân', exact: true }),
  ).toBeVisible()
})

test('an elapsed deadline does not silently change the backend booking status', async ({
  page,
}) => {
  await mockApi(page, { authenticated: true, expired: true })
  await page.goto(`/bookings/${bookingId}`)
  await expect(
    page.getByRole('heading', { name: 'Đã qua hạn thanh toán', exact: true }),
  ).toBeVisible()
  await expect(page.locator('.booking-status')).toHaveText('Chờ thanh toán')
  await expect(page.getByRole('button', { name: 'Cập nhật trạng thái', exact: true })).toBeVisible()
})

test('selection cannot exceed the backend limit of 20 slots', async ({ page }) => {
  await mockApi(page, { authenticated: true, manySlots: true })
  await page.goto(`/courts/${courtId}?date=2026-11-06`)
  const choices = page.locator('.booking-slot')
  await expect(choices).toHaveCount(21)
  for (let index = 0; index < 20; index++) await choices.nth(index).click()
  await expect(choices.nth(20)).toBeDisabled()
  await expect(page.getByText('Đã chọn 20 khung giờ', { exact: true })).toBeVisible()
  await choices.nth(0).click()
  await expect(choices.nth(20)).toBeEnabled()
})

test('a failed availability request can be retried without losing the court page', async ({
  page,
}) => {
  await mockApi(page)
  let failing = true
  await page.route(`**/api/v1/courts/${courtId}/availability?**`, (route) =>
    failing
      ? route.fulfill({
          status: 503,
          json: { code: 'UNAVAILABLE', message: 'Chưa tải được giờ chơi.', status: 503 },
        })
      : route.fulfill({ json: envelope({ courtId, date: '2026-11-06', currency: 'VND', slots }) }),
  )
  await page.goto(`/courts/${courtId}?date=2026-11-06`)
  await expect(
    page.getByRole('heading', { name: 'Chưa tải được lịch sân', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Sân cầu lông An Phú', exact: true }),
  ).toBeVisible()
  failing = false
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(slotButton(page, '08:00')).toBeEnabled()
})

test('manual refresh updates booking and payment independently, including refund summaries', async ({
  page,
}) => {
  await mockApi(page, { authenticated: true })
  let updated = false
  await page.route(`**/api/v1/bookings/${bookingId}`, (route) =>
    route.fulfill({
      json: envelope(
        updated
          ? {
              ...held,
              status: 'CANCELLED',
              cancellationReason: 'Khách đổi lịch',
              cancelledAt: '2026-11-05T00:31:00Z',
            }
          : held,
      ),
    }),
  )
  await page.route(`**/api/v1/bookings/${bookingId}/payments`, (route) =>
    route.fulfill({
      json: envelope([
        {
          id: 'payment-id',
          bookingId,
          expiresAt: held.holdExpiresAt,
          settledTransactionId: null,
          canResumeCheckout: false,
          version: 0,
          createdAt: held.createdAt,
          updatedAt: held.createdAt,
          amount: 210000,
          currency: 'VND',
          status: updated ? 'SUCCEEDED' : 'PENDING',
          settledAt: updated ? '2026-11-05T00:31:00Z' : null,
          attempts: [],
          transactions: [],
          refunds: updated
            ? [
                {
                  id: 'refund-id',
                  paymentTransactionId: 'transaction-id',
                  amount: 210000,
                  currency: 'VND',
                  status: 'COMPLETED',
                  completedAt: '2026-11-05T00:31:00Z',
                  createdAt: '2026-11-05T00:31:00Z',
                },
              ]
            : [],
        },
      ]),
    }),
  )
  await page.goto(`/bookings/${bookingId}`)
  await expect(page.getByText('Chờ thanh toán', { exact: true })).toBeVisible()
  updated = true
  await page.getByRole('button', { name: 'Cập nhật trạng thái', exact: true }).click()
  await expect(page.locator('.booking-status')).toHaveText('Đã hủy')
  await expect(page.getByText('Đã thanh toán', { exact: true })).toBeVisible()
  await expect(page.getByText(/Hoàn tiền:.*Đã hoàn tiền/)).toBeVisible()
  await expect(page.getByText('Khách đổi lịch', { exact: true })).toBeVisible()
})

for (const width of [1280, 390]) {
  test(`court selection and booking pages fit a ${width}px screen`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await mockApi(page, { authenticated: true })
    await page.goto(`/courts/${courtId}?date=2026-11-06`)
    await slotButton(page, '08:00').click()
    await slotButton(page, '09:00').click()
    await page.screenshot({
      path: testInfo.outputPath(`court-selection-${width}.png`),
      fullPage: true,
    })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.goto(`/bookings/${bookingId}`)
    await expect(
      page.getByRole('heading', { name: 'Sân cầu lông An Phú', exact: true }),
    ).toBeVisible()
    await page.screenshot({
      path: testInfo.outputPath(`booking-detail-${width}.png`),
      fullPage: true,
    })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.goto('/bookings')
    await expect(page.locator('.booking-card')).toHaveCount(20)
    await page.screenshot({ path: testInfo.outputPath(`booking-list-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}
for (const status of ['CANCELLED', 'EXPIRED'] as const) {
  test('same slots create a new hold after ' + status, async ({ page }) => {
    await mockApi(page, { authenticated: true })
    const newId = '44444444-4444-4444-8444-444444444444'
    let oldStatus = 'HELD'
    const keys: string[] = []
    await page.route('**/api/v1/bookings/' + bookingId, (route) =>
      route.fulfill({ json: envelope({ ...held, status: oldStatus }) }),
    )
    await page.route('**/api/v1/bookings/' + newId, (route) =>
      route.fulfill({ json: envelope({ ...held, id: newId }) }),
    )
    await page.route('**/api/v1/bookings', (route) => {
      const key = route.request().headers()['idempotency-key']
      keys.push(key)
      const replay = key === keys[0]
      return route.fulfill({
        json: envelope({
          ...held,
          id: replay ? bookingId : newId,
          status: replay ? oldStatus : 'HELD',
        }),
      })
    })
    async function book(expectedId: string) {
      await page.goto(`/courts/${courtId}?date=2026-11-06`)
      await slotButton(page, '08:00').click()
      await page.getByRole('button', { name: 'Đặt sân', exact: true }).click()
      await expect(page).toHaveURL('/bookings/' + expectedId)
    }
    await book(bookingId)
    await book(bookingId)
    oldStatus = status
    await book(newId)
    expect(keys).toHaveLength(3)
    expect(keys[0]).toBeTruthy()
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).toBeTruthy()
    expect(keys[2]).not.toBe(keys[0])
  })
}
for (const destination of ['history', 'previous date'] as const) {
  test('late hold response preserves navigation to ' + destination, async ({ page }) => {
    await mockApi(page, { authenticated: true })
    let releaseResponse!: () => void
    const pending = new Promise<void>((resolve) => {
      releaseResponse = resolve
    })
    await page.route('**/api/v1/bookings', async (route) => {
      await pending
      await route.fulfill({ status: 201, json: envelope(held) })
    })
    await page.goto(`/courts/${courtId}?date=2026-11-07`)
    await page.getByLabel('Ngày chơi', { exact: true }).fill('2026-11-06')
    await slotButton(page, '08:00').click()
    const posted = page.waitForRequest(
      (req) => req.method() === 'POST' && new URL(req.url()).pathname === '/api/v1/bookings',
    )
    await page.getByRole('button', { name: 'Đặt sân', exact: true }).click()
    await posted
    const expected = destination === 'history' ? '/bookings' : `/courts/${courtId}?date=2026-11-07`
    try {
      if (destination === 'history') {
        await page.getByRole('link', { name: 'Lịch đặt của tôi', exact: true }).click()
      } else {
        await page.goBack()
      }
      await expect(page).toHaveURL(expected)
    } finally {
      releaseResponse()
    }
    await expect
      .poll(() =>
        page.evaluate(
          (key) =>
            Object.keys(localStorage)
              .filter((item) => item.startsWith(key + ':'))
              .map((item) => JSON.parse(localStorage.getItem(item) || '{}').bookingId)
              .find(Boolean),
          `sports-booking.hold:${user.id}:${courtId}`,
        ),
      )
      .toBe(bookingId)
    await expect(page).toHaveURL(expected)
  })
}
