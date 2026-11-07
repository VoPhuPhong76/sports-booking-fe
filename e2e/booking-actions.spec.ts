import { expect, test, type Page } from '@playwright/test'

const bookingId = '33333333-3333-4333-8333-333333333333'
const userId = '11111111-1111-4111-8111-111111111111'
const paymentId = '44444444-4444-4444-8444-444444444444'
const envelope = (data: unknown) => ({ code: 'SUCCESS', message: 'OK', data })

async function setup(
  page: Page,
  options: {
    status?: string
    paid?: boolean
    roles?: string[]
    otherCustomer?: boolean
    conflict?: boolean
    lostResponse?: boolean
    failRead?: boolean
    defer?: boolean
    rejectFirst?: boolean
  } = {},
) {
  await page.clock.setFixedTime(new Date('2026-11-05T00:30:00Z'))
  await page.addInitScript(() =>
    sessionStorage.setItem('sports-booking.refresh-token', 'test-refresh'),
  )
  let booking = {
    id: bookingId,
    bookingCode: 'BK-ACTIONS',
    customerId: options.otherCustomer ? 'other' : userId,
    status: options.status || 'PENDING_PAYMENT',
    version: 3,
    totalAmount: 210000,
    currency: 'VND',
    holdExpiresAt: '2026-11-05T00:40:00Z',
    createdAt: '2026-11-05T00:30:00Z',
    slots: [],
    confirmedAt: null,
    cancelledBy: null as string | null,
    cancelledAt: null as string | null,
    cancellationReason: null as string | null,
    completedAt: null,
  }
  const requests: { version: number; reason: string }[] = []
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let reads = 0
  let readBlocked = Boolean(options.failRead)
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
            fullName: 'Nguyễn Minh Anh',
            email: 'test@example.com',
            phone: null,
            status: 'ACTIVE',
            roles: options.roles || ['CUSTOMER'],
            permissions: [],
          },
        }),
      })
    if (path === `/api/v1/bookings/${bookingId}/cancellations`) {
      expect(request.method()).toBe('POST')
      expect(request.headers().authorization).toBe('Bearer test-access')
      expect(request.headers()['idempotency-key']).toBeUndefined()
      requests.push(request.postDataJSON())
      if (options.defer) await gate
      if (options.rejectFirst && requests.length === 1)
        return route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: 'Unavailable' } })
      if (options.conflict && requests.length === 1) {
        booking = { ...booking, version: 4, status: 'CONFIRMED' }
        return route.fulfill({
          status: 409,
          json: { code: 'OPTIMISTIC_LOCK_CONFLICT', message: 'Changed' },
        })
      }
      booking = {
        ...booking,
        status: 'CANCELLED',
        version: booking.version + 1,
        cancelledBy: userId,
        cancelledAt: '2026-11-05T00:30:00Z',
        cancellationReason: requests.at(-1)!.reason,
      }
      if (options.lostResponse)
        return route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: 'Unavailable' } })
      return route.fulfill({ json: envelope(booking) })
    }
    if (path === `/api/v1/bookings/${bookingId}`) {
      reads++
      if (readBlocked && requests.length)
        return route.fulfill({ status: 503, json: { code: 'UNAVAILABLE', message: 'Unavailable' } })
      return route.fulfill({ json: envelope(booking) })
    }
    if (path === `/api/v1/bookings/${bookingId}/payments` && request.method() === 'GET')
      return route.fulfill({
        json: envelope([
          {
            id: paymentId,
            bookingId,
            status: options.paid ? 'SUCCEEDED' : 'PENDING',
            amount: 210000,
            currency: 'VND',
            expiresAt: booking.holdExpiresAt,
            canResumeCheckout: true,
            settledAt: null,
            settledTransactionId: null,
            attempts: [],
            transactions: [],
            refunds: [],
            version: 0,
            createdAt: booking.createdAt,
            updatedAt: booking.createdAt,
          },
        ]),
      })
    return route.fulfill({ status: 404, json: { code: 'NOT_FOUND', message: 'Not found' } })
  })
  await page.goto(`/bookings/${bookingId}`)
  await expect(page.getByRole('heading', { name: 'Chi tiết đặt sân' })).toBeVisible()
  return {
    requests,
    release,
    readCount: () => reads,
    allowReads: () => {
      readBlocked = false
    },
  }
}

test('validates reason, sends latest version and keeps payment pending after cancellation', async ({
  page,
}) => {
  const api = await setup(page)
  const resume = page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true })
  await expect(resume).toBeEnabled()
  await page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true }).click()
  await expect(resume).toBeDisabled()
  const reason = page.getByRole('textbox', { name: 'Lý do hủy' })
  await expect(reason).toBeFocused()
  await reason.fill('   ')
  await page.getByRole('button', { name: 'Xác nhận hủy', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('1 đến 500')
  expect(api.requests).toHaveLength(0)
  await reason.fill('  Đổi lịch thi đấu  ')
  await page.getByRole('button', { name: 'Xác nhận hủy', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'đã được hủy' })).toBeVisible()
  expect(api.requests).toEqual([{ version: 3, reason: 'Đổi lịch thi đấu' }])
  await expect(page.getByText('Đổi lịch thi đấu', { exact: true })).toBeVisible()
  await expect(resume).toHaveCount(0)
  await expect(page.getByText('Chờ thanh toán', { exact: true })).toBeVisible()
  await expect(
    page.getByText('Hủy lượt đặt sân chưa đồng nghĩa đã hoàn tiền.', { exact: false }),
  ).toBeVisible()
  await page.reload()
  await expect(page.getByRole('status').filter({ hasText: 'đã được hủy' })).toBeVisible()
  expect(api.requests).toHaveLength(1)
})

test('closing confirmation restores resume and focus without POST', async ({ page }) => {
  const api = await setup(page)
  const trigger = page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true })
  await trigger.click()
  await page.getByRole('button', { name: 'Giữ lịch đặt' }).click()
  await expect(trigger).toBeFocused()
  await expect(page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true })).toBeEnabled()
  expect(api.requests).toHaveLength(0)
})

test('conflict refreshes version and requires manual confirmation with preserved reason', async ({
  page,
}) => {
  const api = await setup(page, { conflict: true })
  await page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true }).click()
  await page.getByRole('textbox', { name: 'Lý do hủy' }).fill('Đổi lịch')
  const confirm = page.getByRole('button', { name: 'Xác nhận hủy', exact: true })
  await confirm.click()
  await expect(page.getByRole('alert')).toContainText('đã thay đổi')
  await expect(confirm).toBeEnabled()
  expect(api.requests).toHaveLength(1)
  await expect(page.getByRole('textbox', { name: 'Lý do hủy' })).toHaveValue('Đổi lịch')
  await confirm.click()
  await expect(page.getByRole('status').filter({ hasText: 'đã được hủy' })).toBeVisible()
  expect(api.requests).toEqual([
    { version: 3, reason: 'Đổi lịch' },
    { version: 4, reason: 'Đổi lịch' },
  ])
})

for (const scenario of ['lostResponse', 'failRead'] as const) {
  test(`retains cancellation outcome when ${scenario}`, async ({ page }) => {
    const api = await setup(page, { [scenario]: true })
    await page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true }).click()
    await page.getByRole('textbox', { name: 'Lý do hủy' }).fill('Không tham gia được')
    await page.getByRole('button', { name: 'Xác nhận hủy', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'đã được hủy' })).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }),
    ).toHaveCount(0)
    expect(api.requests).toHaveLength(1)
    if (scenario === 'failRead')
      await expect(
        page.getByRole('heading', { name: 'Chưa cập nhật được trạng thái mới nhất' }),
      ).toBeVisible()
  })
}

test('cancellation locks checkout, refresh and duplicate submits while pending', async ({
  page,
}) => {
  const api = await setup(page, { defer: true })
  await page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true }).click()
  await page.getByRole('textbox', { name: 'Lý do hủy' }).fill('Đổi lịch')
  const confirm = page.getByRole('button', { name: 'Xác nhận hủy', exact: true })
  await confirm.click()
  await expect(confirm).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Cập nhật trạng thái' })).toBeDisabled()
  await expect(
    page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }),
  ).toBeDisabled()
  await expect.poll(() => api.requests.length).toBe(1)
  api.release()
  await expect(page.getByRole('status').filter({ hasText: 'đã được hủy' })).toBeVisible()
})

test('uncertain cancellation blocks further actions until a successful fresh read', async ({
  page,
}) => {
  const api = await setup(page, { rejectFirst: true, failRead: true })
  await page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true }).click()
  await page.getByRole('textbox', { name: 'Lý do hủy' }).fill('Đổi lịch')
  const confirm = page.getByRole('button', { name: 'Xác nhận hủy', exact: true })
  await confirm.click()
  await expect(
    page.getByRole('heading', { name: 'Chưa cập nhật được trạng thái mới nhất' }),
  ).toBeVisible()
  await expect(confirm).toBeDisabled()
  await expect(
    page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }),
  ).toBeDisabled()
  expect(api.requests).toHaveLength(1)
  api.allowReads()
  await page.getByRole('button', { name: 'Cập nhật trạng thái' }).click()
  await expect(confirm).toBeEnabled()
  expect(api.requests).toHaveLength(1)
  await confirm.click()
  await expect(page.getByRole('status').filter({ hasText: 'đã được hủy' })).toBeVisible()
  expect(api.requests).toEqual([
    { version: 3, reason: 'Đổi lịch' },
    { version: 3, reason: 'Đổi lịch' },
  ])
})

for (const status of ['CANCELLED', 'EXPIRED', 'COMPLETED']) {
  test(`does not offer cancellation for ${status}`, async ({ page }) => {
    await setup(page, { status })
    await expect(page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true })).toHaveCount(0)
  })
}

test('only offers customer cancellation for their own booking', async ({ page }) => {
  await setup(page, { otherCustomer: true })
  await expect(page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true })).toHaveCount(0)
})

for (const role of ['CUSTOMER', 'PROVIDER', 'ADMIN']) {
  test(`authorized ${role} can cancel confirmed paid booking without changing payment`, async ({
    page,
  }) => {
    await setup(page, { status: 'CONFIRMED', paid: true, roles: [role] })
    await page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true }).click()
    await page.getByRole('textbox', { name: 'Lý do hủy' }).fill('Đổi lịch')
    await page.getByRole('button', { name: 'Xác nhận hủy', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'đã được hủy' })).toBeVisible()
    await expect(page.getByText('Đã thanh toán', { exact: true })).toBeVisible()
  })
}

test('cancellation form fits mobile and desktop', async ({ page }, testInfo) => {
  await setup(page)
  await page.getByRole('button', { name: 'Hủy lượt đặt sân', exact: true }).click()
  await page.getByRole('textbox', { name: 'Lý do hủy' }).fill('Cần đổi sang lịch thi đấu khác')
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({
      path: testInfo.outputPath(`cancellation-${width}.png`),
      fullPage: true,
    })
  }
})
