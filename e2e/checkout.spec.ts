import { expect, test, type Page } from '@playwright/test'

const bookingId = '33333333-3333-4333-8333-333333333333'
const paymentId = '44444444-4444-4444-8444-444444444444'
const userId = '11111111-1111-4111-8111-111111111111'
const action = 'https://pay-sandbox.sepay.vn/v1/checkout/init'
const booking = {
  id: bookingId,
  bookingCode: 'BK-SEPAY-20261105',
  customerId: userId,
  totalAmount: 210000,
  currency: 'VND',
  status: 'HELD',
  holdExpiresAt: '2026-11-05T00:40:00Z',
  createdAt: '2026-11-05T00:30:00Z',
  version: 0,
  slots: [],
  confirmedAt: null,
  cancelledBy: null,
  cancelledAt: null,
  cancellationReason: null,
  completedAt: null,
}
const preparedPayment = {
  id: paymentId,
  bookingId,
  amount: booking.totalAmount,
  currency: 'VND',
  status: 'PENDING',
  expiresAt: booking.holdExpiresAt,
  canResumeCheckout: true,
  settledAt: null,
  settledTransactionId: null,
  version: 0,
  createdAt: booking.createdAt,
  updatedAt: booking.createdAt,
  attempts: [
    {
      id: 'attempt-id',
      attemptNumber: 1,
      provider: 'SEPAY',
      invoiceNumber: 'PAY-test',
      providerOrderId: null,
      providerOrderStatus: null,
      paymentMethod: null,
      amount: booking.totalAmount,
      currency: 'VND',
      status: 'PREPARED',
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
const fields = [
  { name: 'order_amount', value: '210000' },
  { name: 'merchant', value: 'test-merchant' },
  { name: 'currency', value: 'VND' },
  { name: 'operation', value: 'PURCHASE' },
  { name: 'order_description', value: ' Sân A+B, giờ & sân ' },
  { name: 'order_invoice_number', value: 'PAY-test' },
  { name: 'customer_id', value: userId },
  {
    name: 'success_url',
    value: `http://127.0.0.1:5173/bookings/${bookingId}?paymentId=${paymentId}`,
  },
  {
    name: 'error_url',
    value: `http://127.0.0.1:5173/bookings/${bookingId}?paymentId=${paymentId}`,
  },
  {
    name: 'cancel_url',
    value: `http://127.0.0.1:5173/bookings/${bookingId}?paymentId=${paymentId}`,
  },
  { name: 'signature', value: 'test-signature+/=' },
]
const envelope = (data: unknown) => ({
  code: 'SUCCESS',
  message: 'OK',
  data,
  timestamp: '',
  path: '',
})

async function mockCheckout(
  page: Page,
  options: {
    existing?: boolean
    appliedBeforeError?: boolean
    failFirst?: string
    invalidForm?: boolean
    roles?: string[]
    status?: string
    expired?: boolean
    unknown?: boolean
    paymentSucceeded?: boolean
    deferCreate?: boolean
  } = {},
) {
  await page.clock.setFixedTime(new Date('2026-11-05T00:30:00Z'))
  await page.addInitScript(() => {
    if (location.origin === 'http://127.0.0.1:5173')
      sessionStorage.setItem('sports-booking.refresh-token', 'test-refresh')
  })
  const creates: { key: string | undefined; body: unknown }[] = []
  const resumes: { body: string | null; key: string | undefined }[] = []
  const gatewayPosts: {
    body: string | null
    navigation: boolean
    authorization: string | undefined
  }[] = []
  let initialized = Boolean(options.existing)
  let releaseCreate = () => {}
  const gate = new Promise<void>((resolve) => {
    releaseCreate = resolve
  })
  const checkout = {
    paymentId,
    attemptId: 'attempt-id',
    status: 'PENDING',
    amount: booking.totalAmount,
    currency: 'VND',
    expiresAt: booking.holdExpiresAt,
    checkout: {
      action: options.invalidForm ? 'https://untrusted.example/checkout' : action,
      method: 'POST',
      fields,
    },
  }
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.endsWith('/auth/refresh'))
      return route.fulfill({
        json: envelope({
          accessToken: 'test-access',
          refreshToken: 'test-refresh',
          tokenType: 'Bearer',
          expiresIn: 900,
          user: {
            id: userId,
            email: 'test@example.com',
            fullName: 'Nguyễn Minh Anh',
            phone: null,
            status: 'ACTIVE',
            roles: options.roles || ['CUSTOMER'],
            permissions: [],
          },
        }),
      })
    if (path.endsWith('/auth/logout')) return route.fulfill({ status: 204 })
    if (path === `/api/v1/bookings/${bookingId}`)
      return route.fulfill({
        json: envelope({
          ...booking,
          status: options.status || (initialized ? 'PENDING_PAYMENT' : 'HELD'),
          holdExpiresAt: options.expired ? '2026-11-05T00:20:00Z' : booking.holdExpiresAt,
        }),
      })
    if (path === `/api/v1/bookings/${bookingId}/payments`) {
      if (request.method() === 'GET')
        return route.fulfill({
          json: envelope(
            initialized
              ? [
                  {
                    ...preparedPayment,
                    status: options.paymentSucceeded ? 'SUCCEEDED' : 'PENDING',
                    attempts: options.unknown
                      ? [{ ...preparedPayment.attempts[0], status: 'UNKNOWN' }]
                      : preparedPayment.attempts,
                  },
                ]
              : [],
          ),
        })
      expect(request.method()).toBe('POST')
      expect(request.headers().authorization).toBe('Bearer test-access')
      creates.push({ key: request.headers()['idempotency-key'], body: request.postDataJSON() })
      if (options.deferCreate) await gate
      if (creates.length === 1 && options.failFirst) {
        if (options.appliedBeforeError) initialized = true
        return route.fulfill({
          status: options.failFirst === 'PAYMENT_ATTEMPT_IN_PROGRESS' ? 409 : 503,
          json: { code: options.failFirst, message: 'Checkout unavailable', status: 503 },
        })
      }
      initialized = true
      return route.fulfill({ status: 201, json: envelope(checkout) })
    }
    if (path === `/api/v1/payments/${paymentId}/checkout`) {
      resumes.push({ body: request.postData(), key: request.headers()['idempotency-key'] })
      return route.fulfill({ json: envelope(checkout) })
    }
    return route.fulfill({
      status: 404,
      json: { code: 'NOT_FOUND', message: 'Không tìm thấy.', status: 404 },
    })
  })
  // Intercept the navigation: tests never reach SePay or initiate a real charge.
  await page.route('https://pay-sandbox.sepay.vn/**', async (route) => {
    const request = route.request()
    if (request.url() !== action) return route.fulfill({ status: 204 })
    expect(request.method()).toBe('POST')
    gatewayPosts.push({
      body: request.postData(),
      navigation: request.isNavigationRequest(),
      authorization: request.headers().authorization,
    })
    await route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<h1>SePay thử nghiệm</h1>',
    })
  })
  return { creates, resumes, gatewayPosts, releaseCreate }
}

test('preparing checkout disables cancellation until handoff', async ({ page }) => {
  const api = await mockCheckout(page, { deferCreate: true })
  await page.goto(`/bookings/${bookingId}`)
  const cancel = page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true })
  await expect(cancel).toBeEnabled()
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await expect.poll(() => api.creates.length).toBe(1)
  await expect(cancel).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Cập nhật trạng thái' })).toBeDisabled()
  api.releaseCreate()
  await expect(page.getByRole('heading', { name: 'SePay thử nghiệm' })).toBeVisible()
})

test('creates checkout once and navigates with the exact ordered signed form', async ({ page }) => {
  const api = await mockCheckout(page)
  await page.goto(`/bookings/${bookingId}`)
  const button = page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true })
  await expect(button).toBeEnabled()
  await button.evaluate((element) => {
    ;(element as HTMLButtonElement).click()
    ;(element as HTMLButtonElement).click()
  })
  await expect(page.getByRole('heading', { name: 'SePay thử nghiệm' })).toBeVisible()
  expect(api.creates).toHaveLength(1)
  expect(api.creates[0].body).toEqual({})
  expect(api.creates[0].key).toMatch(/^[0-9a-f-]{36}$/)
  expect(api.gatewayPosts).toHaveLength(1)
  expect(api.gatewayPosts[0].navigation).toBe(true)
  expect(api.gatewayPosts[0].authorization).toBeUndefined()
  expect([...new URLSearchParams(api.gatewayPosts[0].body || '')]).toEqual(
    fields.map(({ name, value }) => [name, value]),
  )
})

test('reuses the chosen method and key after an uncertain result and reload', async ({ page }) => {
  const api = await mockCheckout(page, { failFirst: 'UNAVAILABLE' })
  await page.goto(`/bookings/${bookingId}`)
  await page
    .getByLabel('Phương thức thanh toán', { exact: true })
    .selectOption('NAPAS_BANK_TRANSFER')
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Thử lại thanh toán', exact: true })).toBeEnabled()
  await expect(page.getByLabel('Phương thức thanh toán', { exact: true })).toBeDisabled()
  await page.reload()
  await expect(page.getByLabel('Phương thức thanh toán', { exact: true })).toHaveValue(
    'NAPAS_BANK_TRANSFER',
  )
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'SePay thử nghiệm' })).toBeVisible()
  expect(api.creates).toHaveLength(2)
  expect(api.creates[1]).toEqual(api.creates[0])
  expect(api.creates[0].body).toEqual({ paymentMethod: 'NAPAS_BANK_TRANSFER' })
})

test('resumes an existing checkout without creating a new attempt', async ({ page }) => {
  const api = await mockCheckout(page, { existing: true })
  await page.goto(`/bookings/${bookingId}`)
  await page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'SePay thử nghiệm' })).toBeVisible()
  expect(api.creates).toHaveLength(0)
  expect(api.resumes).toEqual([{ body: null, key: undefined }])
})

test('returning with Back refreshes eligibility and never submits automatically', async ({
  page,
}) => {
  const api = await mockCheckout(page)
  await page.goto(`/bookings/${bookingId}`)
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'SePay thử nghiệm' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true })).toBeEnabled()
  expect(api.creates).toHaveLength(1)
  expect(api.gatewayPosts).toHaveLength(1)
  await page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'SePay thử nghiệm' })).toBeVisible()
  expect(api.creates).toHaveLength(1)
  expect(api.resumes).toHaveLength(1)
})

for (const code of ['UNAVAILABLE', 'PAYMENT_ATTEMPT_IN_PROGRESS']) {
  test(`recovers an already-created checkout after ${code}`, async ({ page }) => {
    const api = await mockCheckout(page, { failFirst: code, appliedBeforeError: true })
    await page.goto(`/bookings/${bookingId}`)
    await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
    await expect(
      page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }),
    ).toBeEnabled()
    await page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'SePay thử nghiệm' })).toBeVisible()
    expect(api.creates).toHaveLength(1)
    expect(api.resumes).toHaveLength(1)
  })
}

test('shows gateway configuration errors without navigating or automatically retrying', async ({
  page,
}) => {
  const api = await mockCheckout(page, { failFirst: 'SEPAY_GATEWAY_NOT_CONFIGURED' })
  await page.goto(`/bookings/${bookingId}`)
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Thanh toán SePay hiện chưa khả dụng')
  expect(api.creates).toHaveLength(1)
  expect(api.gatewayPosts).toHaveLength(0)
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
})

for (const options of [
  { name: 'expired hold', expired: true },
  { name: 'cancelled booking', status: 'CANCELLED' },
  { name: 'provider account', roles: ['PROVIDER'] },
  { name: 'unknown outcome', existing: true, unknown: true },
  { name: 'settled payment', existing: true, paymentSucceeded: true },
]) {
  test(`does not offer checkout for ${options.name}`, async ({ page }) => {
    const api = await mockCheckout(page, options)
    await page.goto(`/bookings/${bookingId}`)
    await expect(page.getByRole('heading', { name: 'Thanh toán', exact: true })).toBeVisible()
    await expect(
      page.getByRole('button', { name: /^(Thanh toán qua SePay|Tiếp tục thanh toán)$/ }),
    ).toHaveCount(0)
    expect(api.creates).toHaveLength(0)
    expect(api.gatewayPosts).toHaveLength(0)
  })
}

test('rejects an unexpected checkout action before sending signed fields', async ({ page }) => {
  const api = await mockCheckout(page, { invalidForm: true })
  await page.goto(`/bookings/${bookingId}`)
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Chưa thể mở trang thanh toán')
  expect(api.gatewayPosts).toHaveLength(0)
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
})

test('does not submit a late checkout after logout', async ({ page }) => {
  const api = await mockCheckout(page, { deferCreate: true })
  await page.goto(`/bookings/${bookingId}`)
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Đang chuyển đến SePay…', exact: true }),
  ).toBeDisabled()
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  api.releaseCreate()
  await expect(page.getByRole('link', { name: 'Đăng nhập', exact: true })).toBeVisible()
  expect(api.gatewayPosts).toHaveLength(0)
})

test('does not redirect a late checkout after leaving the booking page', async ({ page }) => {
  const api = await mockCheckout(page, { deferCreate: true })
  await page.goto(`/bookings/${bookingId}`)
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Đang chuyển đến SePay…', exact: true }),
  ).toBeDisabled()
  await page.getByRole('link', { name: 'Khám phá sân', exact: true }).click()
  await expect(page).toHaveURL('/courts')
  const response = page.waitForResponse(
    (item) =>
      item.url().endsWith(`/bookings/${bookingId}/payments`) && item.request().method() === 'POST',
  )
  api.releaseCreate()
  await response
  await page.waitForLoadState('networkidle')
  await expect(page).toHaveURL('/courts')
  expect(api.gatewayPosts).toHaveLength(0)
})

test('checkout controls fit a mobile screen', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockCheckout(page)
  await page.goto(`/bookings/${bookingId}`)
  await expect(
    page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }),
  ).toBeEnabled()
  await page.screenshot({ path: testInfo.outputPath('booking-checkout-390.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('does not hand off checkout while a lazy destination is still loading', async ({ page }) => {
  let releaseRoute!: () => void
  let requested = false
  const routeGate = new Promise<void>((resolve) => {
    releaseRoute = resolve
  })
  await page.route('**/src/features/courts/pages/courts-page.tsx*', async (route) => {
    requested = true
    await routeGate
    await route.continue()
  })
  const api = await mockCheckout(page, { deferCreate: true })
  await page.goto(`/bookings/${bookingId}`)
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await page.getByRole('link', { name: 'Khám phá sân', exact: true }).click()
  await expect.poll(() => requested).toBe(true)
  api.releaseCreate()
  await expect(page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true })).toBeVisible()
  expect(api.gatewayPosts).toHaveLength(0)
  releaseRoute()
  await expect(page).toHaveURL('/courts')
})

test('does not hand off when post-checkout verification reads fail', async ({ page }) => {
  const api = await mockCheckout(page)
  let posted = false
  await page.route(`**/api/v1/bookings/${bookingId}/payments`, async (route) => {
    if (route.request().method() === 'POST') posted = true
    return route.fallback()
  })
  await page.route(`**/api/v1/bookings/${bookingId}`, async (route) =>
    posted ? route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }) : route.fallback(),
  )
  await page.goto(`/bookings/${bookingId}`)
  await page.getByRole('button', { name: 'Thanh toán qua SePay', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Đang chuyển đến SePay…', exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByText('Chưa cập nhật được trạng thái mới nhất', { exact: true }),
  ).toBeVisible()
  expect(api.gatewayPosts).toHaveLength(0)
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
})
