import { expect, test, type Page } from '@playwright/test'

const userId = '11111111-1111-4111-8111-111111111111'
const bookingId = '33333333-3333-4333-8333-333333333333'
const paymentId = '44444444-4444-4444-8444-444444444444'
const courtId = '22222222-2222-4222-8222-222222222222'
const otherCustomer = '55555555-5555-4555-8555-555555555555'
const createdAt = '2026-11-05T00:30:00Z'
const booking = {
  id: bookingId,
  bookingCode: 'BK-MANAGEMENT',
  customerId: userId,
  status: 'CONFIRMED',
  totalAmount: 210000,
  currency: 'VND',
  version: 3,
  createdAt,
  holdExpiresAt: '2026-11-05T00:40:00Z',
  confirmedAt: createdAt,
  cancelledBy: null,
  cancelledAt: null,
  cancellationReason: null,
  completedAt: null,
  slots: [],
}
const payment = {
  id: paymentId,
  bookingId,
  status: 'SUCCEEDED',
  amount: 210000,
  currency: 'VND',
  createdAt,
  updatedAt: createdAt,
  expiresAt: booking.holdExpiresAt,
  settledAt: createdAt,
  settledTransactionId: 'transaction-id',
  canResumeCheckout: false,
  version: 2,
  attempts: [1, 2].map((attemptNumber) => ({
    id: 'attempt-' + attemptNumber,
    attemptNumber,
    provider: 'SEPAY',
    invoiceNumber: 'PAY-INVOICE-' + attemptNumber,
    status: attemptNumber === 1 ? 'FAILED' : 'SUCCEEDED',
    amount: 210000,
    currency: 'VND',
    createdAt,
    expiresAt: booking.holdExpiresAt,
    providerOrderId: 'order-' + attemptNumber,
    providerOrderStatus: 'COMPLETED',
    paymentMethod: 'BANK_TRANSFER',
    version: 0,
    lastReconciledAt: null,
    nextReconcileAt: null,
  })),
  transactions: [
    {
      id: 'transaction-id',
      paymentId,
      paymentAttemptId: 'attempt-2',
      provider: 'SEPAY',
      providerTransactionId: 'TX-SEPAY-123',
      providerTransactionReference: 'ref',
      transactionType: 'PAYMENT',
      providerStatus: 'SUCCESS',
      paymentMethod: 'BANK_TRANSFER',
      amount: 210000,
      currency: 'VND',
      occurredAt: createdAt,
      receivedAt: createdAt,
      resolutionStatus: 'APPLIED',
      resolutionReason: null,
      resolvedBy: null,
      resolvedAt: null,
      version: 0,
    },
  ],
  refunds: [
    {
      id: 'refund-id',
      paymentTransactionId: 'transaction-id',
      amount: 50000,
      currency: 'VND',
      status: 'PROCESSING',
      completedAt: null,
      createdAt,
    },
  ],
}
const envelope = (data: unknown) => ({ code: 'SUCCESS', message: 'OK', data })

async function mockApi(page: Page, roles = ['CUSTOMER'], anonymous = false) {
  await page.clock.setFixedTime(new Date(createdAt))
  if (!anonymous)
    await page.addInitScript(() =>
      sessionStorage.setItem('sports-booking.refresh-token', 'test-refresh'),
    )
  const requests: { method: string; url: URL }[] = []
  const state = {
    paymentError: false,
    bookingError: false,
    missingPayment: false,
    empty: false,
    review: false,
    cancelled: false,
  }
  const pageData = (params: URLSearchParams, item: unknown) => {
    const pageNumber = Number(params.get('page') || 0)
    return {
      items: state.empty ? [] : [item],
      pagination: {
        page: pageNumber,
        size: 20,
        totalElements: state.empty ? 0 : 21,
        totalPages: state.empty ? 0 : 2,
        hasNext: !state.empty && pageNumber === 0,
        hasPrevious: pageNumber > 0,
      },
    }
  }
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    requests.push({ method: request.method(), url })
    const path = url.pathname.replace('/api/v1', '')
    const fail = () =>
      route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: 'Tạm gián đoạn' } })
    if (path === '/auth/refresh')
      return route.fulfill({
        json: envelope({
          accessToken: 'test-access',
          refreshToken: 'test-refresh',
          expiresIn: 900,
          tokenType: 'Bearer',
          user: {
            id: userId,
            fullName: 'Nguyễn Minh Anh',
            email: 'test@example.com',
            phone: null,
            status: 'ACTIVE',
            roles,
            permissions: [],
          },
        }),
      })
    if (path === '/auth/logout') return route.fulfill({ status: 204 })
    expect(request.headers().authorization).toBe('Bearer test-access')
    const currentPayment = {
      ...payment,
      transactions: state.review
        ? [
            {
              ...payment.transactions[0],
              resolutionStatus: 'REVIEW_REQUIRED',
              resolutionReason: 'Cần đối chiếu số tiền',
            },
          ]
        : payment.transactions,
    }
    const currentBooking = {
      ...booking,
      ...(state.cancelled
        ? {
            status: 'CANCELLED',
            version: 4,
            cancelledAt: createdAt,
            cancellationReason: 'Đổi lịch thi đấu',
          }
        : {}),
    }
    if (path === '/payments')
      return state.paymentError
        ? fail()
        : route.fulfill({ json: envelope(pageData(url.searchParams, currentPayment)) })
    if (path === '/bookings')
      return state.bookingError
        ? fail()
        : route.fulfill({ json: envelope(pageData(url.searchParams, currentBooking)) })
    if (path === `/payments/${paymentId}`)
      return state.missingPayment
        ? route.fulfill({
            status: 404,
            json: { code: 'PAYMENT_NOT_FOUND', message: 'Không tìm thấy thanh toán' },
          })
        : route.fulfill({ json: envelope(currentPayment) })
    if (path === `/bookings/${bookingId}`) return route.fulfill({ json: envelope(currentBooking) })
    if (path === `/bookings/${bookingId}/payments`)
      return route.fulfill({ json: envelope([currentPayment]) })
    if (path === `/bookings/${bookingId}/cancellations`) {
      expect(request.method()).toBe('POST')
      expect(request.postDataJSON()).toEqual({ version: 3, reason: 'Đổi lịch thi đấu' })
      state.cancelled = true
      return route.fulfill({
        json: envelope({
          ...currentBooking,
          status: 'CANCELLED',
          version: 4,
          cancelledAt: createdAt,
          cancellationReason: 'Đổi lịch thi đấu',
        }),
      })
    }
    return route.fulfill({ status: 404, json: { code: 'NOT_FOUND', message: 'Không tìm thấy' } })
  })
  const last = (path: string) =>
    requests.findLast((item) => item.url.pathname === '/api/v1' + path)?.url.searchParams
  return { requests, state, last }
}

for (const kind of ['bookings', 'payments'] as const) {
  test(`${kind} filters retain focus, previous rows and form state through history`, async ({
    page,
  }) => {
    await mockApi(page, ['PROVIDER'])
    let release: (() => void) | undefined
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    const status = kind === 'bookings' ? 'CONFIRMED' : 'SUCCEEDED'
    await page.route(`**/api/v1/${kind}?**`, async (route) => {
      if (!new URL(route.request().url()).searchParams.has('status')) return route.fallback()
      await pending
      return route.fulfill({
        json: envelope({
          items: [kind === 'bookings' ? booking : payment],
          pagination: {
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false,
          },
        }),
      })
    })
    await page.goto(`/management/${kind}`)
    const region = page.getByRole('region', {
      name: kind === 'bookings' ? 'Kết quả lịch đặt sân' : 'Kết quả thanh toán',
      exact: true,
    })
    await expect(region.locator('.booking-card')).toHaveCount(1)
    const customer = page.getByLabel('ID khách hàng', { exact: true })
    const input = await customer.elementHandle()
    await page.getByLabel('Trạng thái', { exact: true }).selectOption(status)
    await customer.fill(userId)
    await customer.press('Enter')
    await expect(region.getByRole('status').first()).toContainText('Đang hiển thị kết quả trước đó')
    await expect(customer).toBeFocused()
    expect(await input!.evaluate((element) => element.isConnected)).toBe(true)
    await expect(region.locator('.booking-card')).toHaveCount(1)
    release!()
    await expect(region.locator('.booking-results-count')).toContainText(/^1\s/)
    await expect(customer).toBeFocused()
    await page.goBack()
    await expect(customer).toHaveValue('')
    await expect(page.getByLabel('Trạng thái', { exact: true })).toHaveValue('')
    await page.goForward()
    await expect(customer).toHaveValue(userId)
    await expect(page.getByLabel('Trạng thái', { exact: true })).toHaveValue(status)
    expect(await input!.evaluate((element) => element.isConnected)).toBe(true)
  })
}

test('personal history pins customer scope even with multiple roles and ignores a forged customer filter', async ({
  page,
}) => {
  const api = await mockApi(page, ['CUSTOMER', 'PROVIDER'])
  await page.goto('/payments?customerId=' + otherCustomer)
  await expect(page.getByRole('heading', { name: 'Lịch sử thanh toán' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Xem thanh toán', exact: true })).toBeVisible()
  expect(api.last('/payments')?.get('customerId')).toBe(userId)
  expect(api.last('/payments')?.get('size')).toBe('20')
  await expect(page.getByRole('link', { name: 'Thanh toán của tôi', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Kênh chủ sân', exact: true })).toHaveAttribute(
    'href',
    '/provider',
  )
  expect(api.requests.some((item) => item.url.pathname === '/api/v1/bookings/' + bookingId)).toBe(
    false,
  )
})

test('history filters use Vietnam dates, reset pagination and survive detail and browser history', async ({
  page,
}) => {
  const api = await mockApi(page)
  await page.goto('/payments')
  await page.getByRole('combobox', { name: 'Trạng thái', exact: true }).selectOption('SUCCEEDED')
  await page.getByRole('textbox', { name: 'ID booking', exact: true }).fill(bookingId)
  await page.getByLabel('Từ ngày', { exact: true }).fill('2026-11-05')
  await page.getByLabel('Đến hết ngày', { exact: true }).fill('2026-11-05')
  await page.getByRole('button', { name: 'Áp dụng' }).click()
  await expect.poll(() => api.last('/payments')?.get('from')).toBe('2026-11-04T17:00:00.000Z')
  expect(api.last('/payments')?.get('to')).toBe('2026-11-05T17:00:00.000Z')
  expect(api.last('/payments')?.get('bookingId')).toBe(bookingId)
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(page).toHaveURL(/page=1/)
  await expect.poll(() => api.last('/payments')?.get('page')).toBe('1')
  const filteredUrl = page.url()
  await page.getByRole('link', { name: 'Xem thanh toán', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Chi tiết thanh toán' })).toBeVisible()
  await page.getByRole('link', { name: 'Quay lại danh sách' }).click()
  await expect(page).toHaveURL(filteredUrl)
  await expect(page.getByRole('combobox', { name: 'Trạng thái', exact: true })).toHaveValue(
    'SUCCEEDED',
  )
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(page).toHaveURL(/\/payments$/)
  await page.goBack()
  await expect(page).toHaveURL(filteredUrl)
  await page.getByRole('combobox', { name: 'Trạng thái', exact: true }).selectOption('EXPIRED')
  await page.getByRole('button', { name: 'Áp dụng' }).click()
  await expect.poll(() => api.last('/payments')?.get('status')).toBe('EXPIRED')
  expect(api.last('/payments')?.get('page')).toBe('0')
})

for (const query of [
  'bookingId=bad',
  'from=2026-02-30',
  'from=2026-11-06&to=2026-11-05',
  'status=UNKNOWN',
  'status=PENDING&status=SUCCEEDED',
]) {
  test(`invalid payment filters do not issue an unfiltered read: ${query}`, async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/payments?' + query)
    await expect(page.getByRole('alert')).toBeVisible()
    expect(api.requests.filter((item) => item.url.pathname === '/api/v1/payments')).toHaveLength(0)
    await expect(page.getByRole('button', { name: 'Cập nhật', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
    await expect(page.getByRole('link', { name: 'Xem thanh toán', exact: true })).toBeVisible()
  })
}

test('payment detail shows ordered attempts, transactions, review and refund status without issuing mutations', async ({
  page,
}) => {
  const api = await mockApi(page)
  api.state.review = true
  await page.goto('/payments/' + paymentId)
  await expect(page.getByRole('heading', { name: 'Chi tiết thanh toán' })).toBeVisible()
  const attempts = page
    .getByRole('region', { name: 'Các lần thanh toán' })
    .getByRole('heading', { level: 3 })
  await expect(attempts).toHaveText(['Lần 2 · SEPAY', 'Lần 1 · SEPAY'])
  await expect(page.getByRole('heading', { name: 'TX-SEPAY-123' })).toBeVisible()
  await expect(page.getByText('Cần đối chiếu số tiền', { exact: false })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Hoàn tiền' })).toContainText('Đang xử lý')
  await expect(page.getByRole('status')).toContainText('cần được kiểm tra')
  await expect(page.getByRole('button', { name: /hoàn tiền|đối soát/i })).toHaveCount(0)
  await page.getByRole('button', { name: 'Cập nhật trạng thái' }).click()
  expect(
    api.requests.filter(
      (item) => item.method !== 'GET' && !item.url.pathname.endsWith('/auth/refresh'),
    ),
  ).toHaveLength(0)
  await page.getByRole('link', { name: 'Xem booking và thao tác' }).click()
  await expect(page.getByRole('heading', { name: 'Chi tiết đặt sân' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Xem chi tiết thanh toán' })).toBeVisible()
})

test('invalid and inaccessible payment IDs show safe read states', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/payments/invalid')
  await expect(page.getByRole('heading', { name: 'Mã thanh toán không hợp lệ' })).toBeVisible()
  expect(api.requests.some((item) => item.url.pathname === '/api/v1/payments/invalid')).toBe(false)
  api.state.missingPayment = true
  await page.goto('/payments/' + paymentId)
  await expect(page.getByRole('heading', { name: 'Không tìm thấy thanh toán' })).toBeVisible()
  await expect(page.getByText('210.000', { exact: false })).toHaveCount(0)
})

for (const role of ['PROVIDER', 'ADMIN']) {
  test(`${role} manages filtered booking/payment lists and returns to the filtered booking after cancellation`, async ({
    page,
  }) => {
    const api = await mockApi(page, [role])
    await page.goto('/management/bookings')
    await expect(page.getByRole('heading', { name: 'Quản lý booking' })).toBeVisible()
    if (role === 'ADMIN') {
      await expect(page).toHaveURL('/admin/bookings')
      await expect(page.locator('.site-header, .site-footer')).toHaveCount(0)
    } else {
      await expect(page).toHaveURL('/provider/bookings')
    }
    await page.getByRole('textbox', { name: 'ID khách hàng', exact: true }).fill(userId)
    await page.getByRole('textbox', { name: 'ID sân', exact: true }).fill(courtId)
    await page.getByLabel('Ngày chơi', { exact: true }).fill('2026-11-05')
    await page.getByRole('button', { name: 'Áp dụng' }).click()
    await expect.poll(() => api.last('/bookings')?.get('courtId')).toBe(courtId)
    expect(api.last('/bookings')?.get('customerId')).toBe(userId)
    expect(api.last('/bookings')?.get('date')).toBe('2026-11-05')
    await page.getByRole('button', { name: 'Trang sau' }).click()
    await expect(page).toHaveURL(/page=1/)
    const filteredUrl = page.url()
    await page.getByRole('link', { name: 'Xem chi tiết', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Chi tiết đặt sân' })).toBeVisible()
    if (role === 'ADMIN') await expect(page).toHaveURL('/admin/bookings/' + bookingId)
    await page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true }).click()
    await page.getByRole('textbox', { name: 'Lý do hủy' }).fill('Đổi lịch thi đấu')
    await page.getByRole('button', { name: 'Xác nhận hủy', exact: true }).click()
    await expect(page.getByRole('status')).toContainText('đã được hủy')
    await page.getByRole('link', { name: 'Quay lại quản lý' }).click()
    await expect(page).toHaveURL(filteredUrl)
    await expect(page.getByRole('article').getByText('Đã hủy', { exact: true })).toBeVisible()
    await page
      .getByRole('navigation', {
        name: role === 'ADMIN' ? 'Quản trị hệ thống' : 'Điều hướng kênh chủ sân',
      })
      .getByRole('link', { name: 'Thanh toán', exact: true })
      .click()
    await expect(page.getByRole('heading', { name: 'Quản lý thanh toán' })).toBeVisible()
    expect(api.last('/payments')?.has('customerId')).toBe(false)
    await page.getByRole('textbox', { name: 'ID khách hàng', exact: true }).fill(otherCustomer)
    await page.getByRole('button', { name: 'Áp dụng' }).click()
    await expect.poll(() => api.last('/payments')?.get('customerId')).toBe(otherCustomer)
    await page.getByRole('link', { name: 'Xem thanh toán', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Chi tiết thanh toán' })).toBeVisible()
    if (role === 'ADMIN') {
      await expect(page).toHaveURL('/admin/payments/' + paymentId)
      await expect(page.locator('.site-header, .site-footer')).toHaveCount(0)
    }
    await expect(page.getByRole('button', { name: 'Tiếp tục thanh toán' })).toHaveCount(0)
  })
}

test('customer is blocked from management and provider from personal history before listing', async ({
  page,
}) => {
  const api = await mockApi(page)
  await page.goto('/management/bookings')
  await expect(page).toHaveURL(/\/403$/)
  await page.goto('/management/payments')
  await expect(page).toHaveURL(/\/403$/)
  expect(
    api.requests.some((item) =>
      ['/api/v1/bookings', '/api/v1/payments'].includes(item.url.pathname),
    ),
  ).toBe(false)
})

test('provider cannot open customer-only payment history', async ({ page }) => {
  const api = await mockApi(page, ['PROVIDER'])
  await page.goto('/payments')
  await expect(page).toHaveURL(/\/403$/)
  expect(api.last('/payments')).toBeUndefined()
  await expect(page.getByRole('link', { name: 'Thanh toán của tôi', exact: true })).toHaveCount(0)
})

test('anonymous history redirects to login without financial reads', async ({ page }) => {
  const api = await mockApi(page, [], true)
  await page.goto('/payments?status=PENDING')
  await expect(page).toHaveURL(/\/login$/)
  expect(api.last('/payments')).toBeUndefined()
})

test('list errors retry and empty management results retain working filters', async ({ page }) => {
  const api = await mockApi(page, ['ADMIN'])
  api.state.paymentError = true
  await page.goto('/management/payments')
  await expect(page.getByRole('alert')).toBeVisible()
  api.state.paymentError = false
  api.state.empty = true
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByRole('heading', { name: 'Chưa có thanh toán', exact: true })).toBeVisible()
  api.state.bookingError = true
  await page.goto('/management/bookings')
  await expect(page.getByRole('alert')).toBeVisible()
  api.state.bookingError = false
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(
    page.getByRole('heading', { name: 'Chưa có lượt đặt sân', exact: true }),
  ).toBeVisible()
})

test('invalid managed UUID filters never fetch a broader booking list', async ({ page }) => {
  const api = await mockApi(page, ['ADMIN'])
  await page.goto('/management/bookings?courtId=invalid')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(api.last('/bookings')).toBeUndefined()
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(page.getByRole('link', { name: 'Xem chi tiết', exact: true })).toBeVisible()
})

for (const width of [390, 1280]) {
  test(`payment history, detail and management fit ${width}px with all roles`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    await mockApi(page, ['CUSTOMER', 'PROVIDER'])
    for (const [name, path, heading] of [
      ['history', '/payments', 'Lịch sử thanh toán'],
      ['detail', '/payments/' + paymentId, 'Chi tiết thanh toán'],
      ['bookings', '/management/bookings', 'Quản lý booking'],
      ['payments', '/management/payments', 'Quản lý thanh toán'],
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
      await page.screenshot({ path: testInfo.outputPath(`${name}-${width}.png`), fullPage: true })
    }
  })
}
