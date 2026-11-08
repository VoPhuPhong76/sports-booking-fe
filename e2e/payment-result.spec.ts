import { expect, test, type Page } from '@playwright/test'

const paymentId = '44444444-4444-4444-8444-444444444444'
const bookingId = '33333333-3333-4333-8333-333333333333'
const userId = '11111111-1111-4111-8111-111111111111'
const resultUrl = `/payments/result?paymentId=${paymentId}`
const booking = {
  id: bookingId,
  bookingCode: 'BK-ANPHU-20261105',
  customerId: userId,
  status: 'PENDING_PAYMENT',
  totalAmount: 210000,
  currency: 'VND',
  holdExpiresAt: '2026-11-05T00:40:00Z',
  createdAt: '2026-11-05T00:30:00Z',
  version: 0,
  slots: [],
  confirmedAt: null,
  cancelledAt: null,
  cancelledBy: null,
  cancellationReason: null,
  completedAt: null,
}
const payment = {
  id: paymentId,
  bookingId,
  amount: booking.totalAmount,
  currency: 'VND',
  status: 'PENDING',
  expiresAt: booking.holdExpiresAt,
  settledAt: null,
  settledTransactionId: null,
  canResumeCheckout: true,
  version: 0,
  createdAt: booking.createdAt,
  updatedAt: booking.createdAt,
  attempts: [
    {
      id: 'attempt',
      attemptNumber: 1,
      provider: 'SEPAY',
      invoiceNumber: 'PAY-result',
      status: 'PREPARED',
      providerOrderId: null,
      providerOrderStatus: null,
      paymentMethod: null,
      amount: booking.totalAmount,
      currency: 'VND',
      expiresAt: booking.holdExpiresAt,
      lastReconciledAt: null,
      nextReconcileAt: null,
      version: 0,
      createdAt: booking.createdAt,
    },
  ],
  transactions: [],
  refunds: [],
}
const user = {
  id: userId,
  fullName: 'Nguyễn Minh Anh',
  email: 'test@example.com',
  phone: null,
  status: 'ACTIVE',
  roles: ['CUSTOMER'],
  permissions: [],
}
const tokens = {
  accessToken: 'test-access',
  refreshToken: 'test-refresh',
  tokenType: 'Bearer',
  expiresIn: 900,
  user,
}
const envelope = (data: unknown) => ({
  code: 'SUCCESS',
  message: 'OK',
  data,
  timestamp: '',
  path: '',
})
const paymentStatus = (page: Page) =>
  page.getByText('Trạng thái thanh toán', { exact: true }).locator('..').locator('dd')

async function mockResult(
  page: Page,
  options: {
    authenticated?: boolean
    statuses?: string[]
    bookingStatus?: string
    unknown?: boolean
    bookingError?: boolean
    paymentError?: number
    roundTrip?: boolean
  } = {},
) {
  await page.clock.install({ time: new Date('2026-11-05T00:30:00Z') })
  if (options.authenticated !== false)
    await page.addInitScript(() => {
      if (location.origin === 'http://127.0.0.1:5173')
        sessionStorage.setItem('sports-booking.refresh-token', 'test-refresh')
    })
  let stage = 0
  let failing = Boolean(options.paymentError)
  const calls = {
    payments: 0,
    bookings: 0,
    creates: 0,
    resumes: 0,
    refreshes: 0,
    advance: () => {
      stage++
    },
    recover: () => {
      failing = false
    },
  }
  let latest = options.statuses?.[0] || 'PENDING'
  let created = false
  const currentPayment = () => ({
    ...payment,
    status: latest,
    settledAt: latest === 'SUCCEEDED' ? '2026-11-05T00:31:00Z' : null,
    attempts: [
      {
        ...payment.attempts[0],
        status: options.unknown ? 'UNKNOWN' : latest === 'SUCCEEDED' ? 'SUCCEEDED' : 'PREPARED',
      },
    ],
  })
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.endsWith('/auth/refresh') || path.endsWith('/auth/login')) {
      calls.refreshes++
      return route.fulfill({ json: envelope(tokens) })
    }
    if (path.endsWith('/auth/logout')) return route.fulfill({ status: 204 })
    if (path === `/api/v1/payments/${paymentId}`) {
      expect(request.headers().authorization).toBe('Bearer test-access')
      calls.payments++
      if (options.paymentError && failing)
        return route.fulfill({
          status: options.paymentError,
          json: {
            code: options.paymentError === 404 ? 'PAYMENT_NOT_FOUND' : 'UNAVAILABLE',
            message: 'Không thể đọc thanh toán.',
            status: options.paymentError,
          },
        })
      latest = options.statuses?.[Math.min(stage, options.statuses.length - 1)] || 'PENDING'
      return route.fulfill({ json: envelope(currentPayment()) })
    }
    if (path === `/api/v1/bookings/${bookingId}`) {
      calls.bookings++
      if (options.bookingError)
        return route.fulfill({
          status: 503,
          json: { code: 'UNAVAILABLE', message: 'Chưa tải được đặt sân.', status: 503 },
        })
      return route.fulfill({
        json: envelope({
          ...booking,
          status:
            options.bookingStatus ||
            (latest === 'SUCCEEDED'
              ? 'CONFIRMED'
              : options.roundTrip && !created
                ? 'HELD'
                : 'PENDING_PAYMENT'),
        }),
      })
    }
    if (path === `/api/v1/bookings/${bookingId}/payments`) {
      if (request.method() === 'GET')
        return route.fulfill({
          json: envelope(options.roundTrip && !created ? [] : [currentPayment()]),
        })
      calls.creates++
      created = true
      return route.fulfill({
        status: 201,
        json: envelope({
          paymentId,
          attemptId: 'attempt',
          status: 'PENDING',
          amount: booking.totalAmount,
          currency: 'VND',
          expiresAt: booking.holdExpiresAt,
          checkout: {
            action: 'https://pay-sandbox.sepay.vn/v1/checkout/init',
            method: 'POST',
            fields: [
              { name: 'order_amount', value: '210000' },
              { name: 'signature', value: 'test-signature' },
              { name: 'success_url', value: 'http://127.0.0.1:5173' + resultUrl },
            ],
          },
        }),
      })
    }
    if (path.endsWith('/checkout')) calls.resumes++
    return route.fulfill({
      status: 404,
      json: { code: 'NOT_FOUND', message: 'Không tìm thấy.', status: 404 },
    })
  })
  await page.route('https://pay-sandbox.sepay.vn/**', (route) =>
    route.request().url().endsWith('/v1/checkout/init')
      ? route.fulfill({ status: 303, headers: { location: 'http://127.0.0.1:5173' + resultUrl } })
      : route.fulfill({ status: 204 }),
  )
  return calls
}

test('polls after redirect and confirms success only after both resources settle', async ({
  page,
}) => {
  const calls = await mockResult(page, { statuses: ['PENDING', 'SUCCEEDED'] })
  await page.goto(resultUrl + '&outcome=success')
  await expect(paymentStatus(page)).toHaveText('Chờ thanh toán')
  await expect(
    page.getByRole('heading', { name: 'Thanh toán thành công', exact: true }),
  ).toHaveCount(0)
  const initialBookings = calls.bookings
  calls.advance()
  await page.clock.runFor(3100)
  await expect(
    page.getByRole('heading', { name: 'Thanh toán thành công', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Đã xác nhận', { exact: true })).toBeVisible()
  const reads = calls.payments
  await page.clock.fastForward(15000)
  expect(calls.payments).toBe(reads)
  expect(calls.bookings).toBe(initialBookings + 1)
  expect(calls.creates + calls.resumes).toBe(0)
})

test('completes the checkout, gateway redirect and result polling round trip', async ({ page }) => {
  const calls = await mockResult(page, { roundTrip: true, statuses: ['PENDING', 'SUCCEEDED'] })
  await page.goto(`/bookings/${bookingId}`)
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await expect(page).toHaveURL(resultUrl)
  await expect(paymentStatus(page)).toHaveText('Chờ thanh toán')
  calls.advance()
  await page.clock.runFor(3100)
  await expect(
    page.getByRole('heading', { name: 'Thanh toán thành công', exact: true }),
  ).toBeVisible()
  expect(calls.creates).toBe(1)
})

test('login restores the exact callback URL before reading private payment data', async ({
  page,
}) => {
  const calls = await mockResult(page, { authenticated: false, statuses: ['SUCCEEDED'] })
  await page.goto(resultUrl + '&outcome=cancel')
  await expect(page).toHaveURL('/login')
  expect(calls.payments).toBe(0)
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).toHaveURL(resultUrl + '&outcome=cancel')
  await expect(
    page.getByRole('heading', { name: 'Thanh toán thành công', exact: true }),
  ).toBeVisible()
  const reads = calls.payments
  await page.clock.fastForward(15000)
  expect(calls.payments).toBe(reads)
})

test('stops after 60 seconds without declaring failure and allows an explicit fresh check', async ({
  page,
}) => {
  const calls = await mockResult(page)
  await page.goto(resultUrl)
  await expect(paymentStatus(page)).toHaveText('Chờ thanh toán')
  await page.clock.fastForward(61000)
  await expect(
    page.getByRole('heading', { name: 'Chưa có kết quả cuối cùng', exact: true }),
  ).toBeVisible()
  const reads = calls.payments
  await page.clock.fastForward(15000)
  expect(calls.payments).toBe(reads)
  await page.getByRole('button', { name: 'Kiểm tra lại', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Đang xác minh thanh toán', exact: true }),
  ).toBeVisible()
  await expect.poll(() => calls.payments).toBe(reads + 1)
})

for (const item of [
  { name: 'unknown outcome', unknown: true, title: 'Giao dịch cần được kiểm tra' },
  {
    name: 'expired booking',
    bookingStatus: 'EXPIRED',
    title: 'Lượt thanh toán hoặc giữ chỗ đã hết hạn',
  },
  {
    name: 'cancelled booking',
    bookingStatus: 'CANCELLED',
    title: 'Lượt thanh toán hoặc đặt sân đã hủy',
  },
  {
    name: 'collected money and cancelled booking',
    statuses: ['SUCCEEDED'],
    bookingStatus: 'CANCELLED',
    title: 'Đã ghi nhận thanh toán',
  },
])
  test(`stops polling for ${item.name}`, async ({ page }) => {
    const calls = await mockResult(page, item)
    await page.goto(resultUrl)
    await expect(page.getByRole('heading', { name: item.title, exact: true })).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Thanh toán thành công', exact: true }),
    ).toHaveCount(0)
    const reads = calls.payments
    await page.clock.fastForward(15000)
    expect(calls.payments).toBe(reads)
  })

test('preserves a settled payment if booking lookup fails without claiming booking success', async ({
  page,
}) => {
  const calls = await mockResult(page, { statuses: ['SUCCEEDED'], bookingError: true })
  await page.goto(resultUrl)
  await expect(
    page.getByRole('heading', { name: 'Chưa tải được thông tin đặt sân', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Đã thanh toán', { exact: true })).toBeVisible()
  const reads = { payments: calls.payments, bookings: calls.bookings }
  await page.clock.fastForward(15000)
  expect(calls.payments).toBe(reads.payments)
  expect(calls.bookings).toBe(reads.bookings)
})

test('stops on transport errors and only retries after a user action', async ({ page }) => {
  const calls = await mockResult(page, {
    paymentError: 503,
    statuses: ['SUCCEEDED'],
  })
  await page.goto(resultUrl)
  await expect(
    page.getByRole('heading', { name: 'Chưa kiểm tra được thanh toán', exact: true }),
  ).toBeVisible()
  const reads = calls.payments
  await page.clock.fastForward(65000)
  await expect(
    page.getByRole('heading', { name: 'Chưa kiểm tra được thanh toán', exact: true }),
  ).toBeVisible()
  expect(calls.payments).toBe(reads)
  calls.recover()
  await page.getByRole('button', { name: 'Kiểm tra lại', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Thanh toán thành công', exact: true }),
  ).toBeVisible()
  expect(calls.payments).toBe(reads + 1)
})

test('invalid and duplicate payment IDs never query financial resources', async ({ page }) => {
  const calls = await mockResult(page)
  for (const query of [
    '',
    '?paymentId=invalid',
    `?paymentId=${paymentId}&paymentId=${paymentId}`,
  ]) {
    await page.goto('/payments/result' + query)
    await expect(
      page.getByRole('heading', { name: 'Liên kết thanh toán không hợp lệ', exact: true }),
    ).toBeVisible()
  }
  expect(calls.payments + calls.bookings).toBe(0)
})

test('404 is a terminal read failure and is not retried automatically', async ({ page }) => {
  const calls = await mockResult(page, { paymentError: 404 })
  await page.goto(resultUrl)
  await expect(
    page.getByRole('heading', { name: 'Không tìm thấy thanh toán', exact: true }),
  ).toBeVisible()
  const reads = calls.payments
  await page.clock.fastForward(15000)
  expect(calls.payments).toBe(reads)
  expect(calls.bookings).toBe(0)
})

test('leaving the result page stops its polling loop', async ({ page }) => {
  const calls = await mockResult(page)
  await page.goto(resultUrl)
  await expect(paymentStatus(page)).toHaveText('Chờ thanh toán')
  await page.getByRole('link', { name: 'Xem chi tiết đặt sân', exact: true }).click()
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
  await expect(page.getByRole('heading', { name: 'Chi tiết đặt sân', exact: true })).toBeVisible()
  const reads = calls.payments
  await page.clock.fastForward(15000)
  expect(calls.payments).toBe(reads)
})

for (const width of [1280, 390])
  test(`result receipt fits a ${width}px screen`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await mockResult(page, { statuses: ['SUCCEEDED'] })
    await page.goto(resultUrl)
    await expect(
      page.getByRole('heading', { name: 'Thanh toán thành công', exact: true }),
    ).toBeVisible()
    await page.screenshot({
      path: testInfo.outputPath(`payment-result-${width}.png`),
      fullPage: true,
    })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
for (const path of ['success', 'error', 'cancel']) {
  test('legacy return /' + path + ' reads the actual payment result', async ({ page }) => {
    const calls = await mockResult(page, { statuses: ['SUCCEEDED'] })
    await page.goto('/' + path + '?paymentId=' + paymentId)
    await expect(page).toHaveURL(resultUrl)
    await expect(
      page.getByRole('heading', { name: 'Thanh toán thành công', exact: true }),
    ).toBeVisible()
    expect(calls.payments).toBeGreaterThan(0)
    expect(calls.creates).toBe(0)
  })
}
test('legacy return keeps paymentId through login', async ({ page }) => {
  await mockResult(page, { authenticated: false, statuses: ['SUCCEEDED'] })
  await page.goto('/success?paymentId=' + paymentId)
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('example-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).toHaveURL(resultUrl)
  await expect(
    page.getByRole('heading', { name: 'Thanh toán thành công', exact: true }),
  ).toBeVisible()
})
