import { expect, test, type Page } from '@playwright/test'

const userId = '11111111-1111-4111-8111-111111111111'
const courtId = '22222222-2222-4222-8222-222222222222'
const bookingId = '33333333-3333-4333-8333-333333333333'
const paymentId = '44444444-4444-4444-8444-444444444444'
const receiptId = '55555555-5555-4555-8555-555555555555'
const refundId = '66666666-6666-4666-8666-666666666666'
const reviewId = '77777777-7777-4777-8777-777777777777'
const evidenceId = '88888888-8888-4888-8888-888888888888'
const createdAt = '2030-01-01T00:00:00Z'
const envelope = (data: unknown) => ({ code: 'SUCCESS', message: 'OK', data })
const pagination = (count: number, page = 0, size = 20) => ({
  page,
  size,
  totalElements: count,
  totalPages: Math.ceil(count / size),
  hasNext: (page + 1) * size < count,
  hasPrevious: page > 0,
})

async function setup(
  page: Page,
  options: {
    role?: string
    status?: string
    refundStatus?: string
    holdLost?: boolean
    createLost?: boolean
    completionLost?: boolean
    stream?: boolean
    versionConflict?: boolean
  } = {},
) {
  await page.clock.setFixedTime(new Date('2030-01-01T00:30:00Z'))
  await page.addInitScript(() =>
    sessionStorage.setItem('sports-booking.refresh-token', 'test-refresh'),
  )
  const role = options.role || 'CUSTOMER'
  const user = {
    id: userId,
    email: 'test@example.com',
    fullName: 'Người thử nghiệm',
    phone: null,
    status: 'ACTIVE',
    roles: [role],
    permissions: ['USER_READ_SELF'],
  }
  const court = {
    id: courtId,
    ownerId: userId,
    sportId: 'sport',
    sportName: 'Cầu lông',
    name: 'Sân thử nghiệm',
    address: '123 Đường thể thao',
    city: 'TP Hồ Chí Minh',
    ward: null,
    description: null,
    status: 'ACTIVE',
    amenities: [],
    rules: null,
    images: [],
    coverImageUrl: null,
  }
  const booking = {
    id: bookingId,
    bookingCode: 'BK-WORKFLOW',
    customerId: userId,
    totalAmount: 200000,
    currency: 'VND',
    status: options.status || 'HELD',
    holdExpiresAt: '2030-01-01T01:00:00Z',
    confirmedAt: null as string | null,
    cancelledBy: null,
    cancelledAt: null,
    cancellationReason: null,
    completedAt: null as string | null,
    version: 0,
    createdAt,
    slots: [
      {
        id: 'slot',
        courtId,
        startAt:
          options.status === 'CONFIRMED' || options.status === 'COMPLETED'
            ? '2029-12-31T01:00:00Z'
            : '2030-01-02T01:00:00Z',
        endAt:
          options.status === 'CONFIRMED' || options.status === 'COMPLETED'
            ? '2029-12-31T02:00:00Z'
            : '2030-01-02T02:00:00Z',
        priceAmount: 200000,
        currency: 'VND',
        status: options.status || 'HELD',
        version: 0,
      },
    ],
  }
  const payment = {
    id: paymentId,
    bookingId,
    amount: 200000,
    currency: 'VND',
    status: 'SUCCEEDED',
    expiresAt: booking.holdExpiresAt,
    settledTransactionId: receiptId,
    settledAt: createdAt,
    canResumeCheckout: false,
    version: 0,
    createdAt,
    updatedAt: createdAt,
    attempts: [
      {
        id: 'attempt',
        attemptNumber: 1,
        provider: 'SEPAY',
        invoiceNumber: 'PAY-WORKFLOW',
        providerOrderId: 'gateway-order',
        providerOrderStatus: 'CAPTURED',
        paymentMethod: 'BANK_TRANSFER',
        amount: 200000,
        currency: 'VND',
        status: 'SUCCEEDED',
        expiresAt: booking.holdExpiresAt,
        lastReconciledAt: null,
        nextReconcileAt: null,
        version: 0,
        createdAt,
      },
    ],
    transactions: [
      {
        id: receiptId,
        paymentId,
        paymentAttemptId: 'attempt',
        provider: 'SEPAY',
        providerTransactionId: 'SEPAY-123',
        providerTransactionReference: 'BANK-123',
        transactionType: 'PAYMENT',
        providerStatus: 'APPROVED',
        paymentMethod: 'BANK_TRANSFER',
        amount: 200000,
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
  }
  const initialRefund = {
    id: refundId,
    paymentId,
    paymentTransactionId: receiptId,
    amount: 50000,
    currency: 'VND',
    status: options.refundStatus || 'REQUESTED',
    reason: 'Khách thay đổi kế hoạch',
    requestedBy: userId,
    processedBy: null as string | null,
    processingStartedAt: null as string | null,
    completedAt: null as string | null,
    refundReference: null as string | null,
    evidenceAssetId: null as string | null,
    adminNote: null as string | null,
    version: 0,
    createdAt,
    updatedAt: createdAt,
  }
  const notices = Array.from({ length: 21 }, (_, index) => ({
    id: `99999999-9999-4999-8999-${String(index).padStart(12, '0')}`,
    type: 'BOOKING_CONFIRMED',
    title: 'Đặt sân thành công ' + (index + 1),
    body: 'Lượt đặt BK-WORKFLOW đã được xác nhận.',
    resourceType: 'BOOKING',
    resourceId: bookingId,
    createdAt,
    readAt: null as string | null,
  }))
  const state = {
    booking,
    payment,
    refund: options.refundStatus ? initialRefund : (null as typeof initialRefund | null),
    review: null as {
      review: {
        id: string
        courtId: string
        stars: number
        comment: string
        reply: string | null
        createdAt: string
        version: number
      }
      hidden: boolean
      reason: string | null
    } | null,
    notices,
    held: false,
    completed: 0,
    reconciled: 0,
    streams: 0,
    reads: 0,
    deletedReview: false,
    holds: [] as { key: string | undefined; body: unknown }[],
    creates: [] as { key: string | undefined; body: unknown }[],
    completions: [] as { key: string | undefined; body: unknown }[],
    decisions: [] as string[],
    uploads: [] as unknown[],
    seen: [] as string[],
    refundReads: [] as string[],
  }
  await page.route('https://images.s3.ap-southeast-1.amazonaws.com/**', (route) =>
    route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' } }),
  )
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname,
      method = request.method()
    state.seen.push(method + ' ' + path)
    const ok = (data: unknown, status = 200) => route.fulfill({ status, json: envelope(data) })
    const fail = (code: string, status = 409) =>
      route.fulfill({ status, json: { code, message: code } })
    if (path.endsWith('/auth/refresh') || path.endsWith('/auth/login'))
      return ok({
        accessToken: 'test-access',
        refreshToken: 'test-refresh',
        tokenType: 'Bearer',
        expiresIn: 900,
        user,
      })
    if (path.endsWith('/auth/logout')) return route.fulfill({ status: 204 })
    if (path.endsWith('/users/me')) return ok(user)
    if (path === `/api/v1/courts/${courtId}`) return ok(court)
    if (path === `/api/v1/courts/${courtId}/availability`)
      return ok({
        courtId,
        date: url.searchParams.get('date'),
        currency: 'VND',
        slots: [
          {
            startTime: '08:00:00',
            endTime: '09:00:00',
            totalPrice: 200000,
            priceConfigured: true,
            closed: false,
            available: !state.held,
            unavailableReason: state.held ? 'HELD' : null,
          },
        ],
      })
    if (path === '/api/v1/bookings' && method === 'POST') {
      state.holds.push({ key: request.headers()['idempotency-key'], body: request.postDataJSON() })
      state.held = true
      if (options.holdLost && state.holds.length === 1) return fail('UNAVAILABLE', 503)
      return ok(state.booking, 201)
    }
    if (path === `/api/v1/bookings/${bookingId}/completion`) {
      expect(request.postData()).toBeNull()
      state.completed++
      state.booking.status = 'COMPLETED'
      state.booking.completedAt = createdAt
      state.booking.slots[0].status = 'COMPLETED'
      return ok(state.booking)
    }
    if (path === `/api/v1/bookings/${bookingId}`) return ok(state.booking)
    if (path === `/api/v1/bookings/${bookingId}/payments`)
      return ok([{ ...state.payment, refunds: state.refund ? [state.refund] : [] }])
    if (path === `/api/v1/payments/${paymentId}/reconciliation`) {
      expect(method).toBe('POST')
      state.reconciled++
      return ok({ paymentId, attemptId: 'attempt', requestedAt: createdAt }, 202)
    }
    if (path === `/api/v1/payments/${paymentId}`)
      return ok({ ...state.payment, refunds: state.refund ? [state.refund] : [] })
    if (path === '/api/v1/payments/refunds') {
      if (method === 'POST') {
        state.creates.push({
          key: request.headers()['idempotency-key'],
          body: request.postDataJSON(),
        })
        if (options.createLost && state.creates.length === 1) {
          state.refund = { ...initialRefund, ...request.postDataJSON() }
          return fail('UNAVAILABLE', 503)
        }
        if (state.refund && state.creates[0]?.key === request.headers()['idempotency-key'])
          return ok(state.refund)
        state.refund = { ...initialRefund, ...request.postDataJSON() }
        return ok(state.refund, 201)
      }
      state.refundReads.push(url.search)
      return ok({
        items: state.refund ? [state.refund] : [],
        pagination: pagination(state.refund ? 1 : 0),
      })
    }
    if (path.startsWith(`/api/v1/payments/refunds/${refundId}`)) {
      if (!state.refund) return fail('REFUND_NOT_FOUND', 404)
      if (method === 'GET') return ok(state.refund)
      const action = path.split('/').at(-1)!,
        body = request.postDataJSON()
      if (options.versionConflict && !state.decisions.length) {
        state.decisions.push('conflict')
        state.refund.version++
        return fail('OPTIMISTIC_LOCK_CONFLICT')
      }
      if (action === 'completion') {
        state.completions.push({ key: request.headers()['idempotency-key'], body })
        if (options.completionLost && state.completions.length === 1)
          return fail('UNAVAILABLE', 503)
        expect(body.version).toBe(state.refund.version)
        state.refund = {
          ...state.refund,
          status: 'COMPLETED',
          refundReference: body.refundReference,
          evidenceAssetId: body.evidenceAssetId,
          adminNote: body.adminNote,
          completedAt: createdAt,
          version: state.refund.version + 1,
        }
      } else {
        expect(body.version).toBe(state.refund.version)
        state.decisions.push(action)
        state.refund.status =
          action === 'processing' ? 'PROCESSING' : action === 'rejection' ? 'REJECTED' : 'CANCELLED'
        state.refund.version++
      }
      return ok(state.refund)
    }
    if (path === '/api/v1/uploads' && method === 'POST') {
      state.uploads.push(request.postDataJSON())
      return ok(
        {
          uploadId: evidenceId,
          uploadUrl:
            'https://images.s3.ap-southeast-1.amazonaws.com/staging/evidence?X-Amz-Signature=test',
          method: 'PUT',
          headers: { 'Content-Type': 'image/png' },
          expiresAt: '2030-01-01T00:35:00Z',
        },
        201,
      )
    }
    if (path === `/api/v1/uploads/${evidenceId}/complete`)
      return ok({ uploadId: evidenceId, status: 'READY', contentType: 'image/png', sizeBytes: 68 })
    if (path.startsWith('/api/v1/uploads/') && method === 'DELETE')
      return route.fulfill({ status: 204 })
    if (path === '/api/v1/notifications/stream') {
      state.streams++
      expect(request.headers().authorization).toBe('Bearer test-access')
      expect(request.headers().accept).toBe('text/event-stream')
      expect(url.search).toBe('')
      if (options.stream && state.streams === 1) {
        state.notices[0].title = 'Thông báo vừa nhận từ hệ thống'
        return route.fulfill({
          contentType: 'text/event-stream',
          body: 'event: ready\r\ndata: {}\r\n\r\nevent: notification.sync\r\ndata: {"reason":"SUBSCRIPTION_READY"}\r\n\r\nevent: notification.changed\r\ndata: {"action":"CREATED"}\r\n\r\n',
        })
      }
      return fail('STREAM_UNAVAILABLE', 503)
    }
    if (path === '/api/v1/notifications/unread-count') {
      state.reads++
      return ok({ unreadCount: state.notices.filter((item) => !item.readAt).length })
    }
    if (path === '/api/v1/notifications/read-all') {
      expect(method).toBe('PATCH')
      state.notices.forEach((item) => {
        item.readAt = createdAt
      })
      return ok(null)
    }
    if (path === '/api/v1/notifications') {
      const page = Number(url.searchParams.get('page'))
      return ok({
        items: state.notices.slice(page * 20, (page + 1) * 20),
        pagination: pagination(state.notices.length, page),
      })
    }
    if (/\/notifications\/[^/]+\/read$/.test(path)) {
      expect(method).toBe('PATCH')
      const item = state.notices.find((item) => path.includes(item.id))!
      item.readAt = createdAt
      return ok(item)
    }
    if (path === `/api/v1/courts/${courtId}/reviews`)
      return ok({
        averageStars: state.review ? state.review.review.stars : null,
        reviews: {
          items: state.review ? [state.review.review] : [],
          pagination: pagination(state.review ? 1 : 0),
        },
      })
    if (path === `/api/v1/bookings/${bookingId}/review`) {
      if (method === 'GET') return state.review ? ok(state.review) : fail('REVIEW_NOT_FOUND', 404)
      const body = request.postDataJSON()
      state.review = {
        review: {
          id: reviewId,
          courtId,
          stars: body.stars,
          comment: body.comment,
          reply: null,
          createdAt,
          version: 0,
        },
        hidden: false,
        reason: null,
      }
      return ok(state.review, 201)
    }
    if (path === `/api/v1/reviews/${reviewId}`) {
      if (method === 'DELETE') {
        expect(url.searchParams.get('version')).toBe(String(state.review!.review.version))
        state.deletedReview = true
        state.review = null
        return route.fulfill({ status: 204 })
      }
      const body = request.postDataJSON()
      expect(body.version).toBe(state.review!.review.version)
      state.review!.review = { ...state.review!.review, ...body, version: body.version + 1 }
      return ok(state.review)
    }
    if (path === `/api/v1/provider/reviews/${reviewId}/reply`) {
      const body = request.postDataJSON()
      expect(body.version).toBe(state.review!.review.version)
      state.review!.review.reply = body.text
      state.review!.review.version++
      return ok(state.review!.review)
    }
    if (path === '/api/v1/bookings' || path === '/api/v1/bookings/me')
      return ok({ items: [state.booking], pagination: pagination(1) })
    if (path === '/api/v1/payments')
      return ok({
        items: [{ ...state.payment, refunds: state.refund ? [state.refund] : [] }],
        pagination: pagination(1),
      })
    return fail('NOT_FOUND', 404)
  })
  return state
}

test('a lost hold response can be recovered after reload even when availability reports HELD', async ({
  page,
}) => {
  const state = await setup(page, { holdLost: true })
  await page.goto(`/courts/${courtId}?date=2030-01-02`)
  await page.getByRole('button', { name: /^08:00 –/ }).click()
  await page.getByRole('button', { name: 'Đặt sân', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Thử lại giữ chỗ', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: /^08:00 –/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Kiểm tra yêu cầu giữ chỗ', exact: true }).click()
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
  expect(state.holds).toHaveLength(2)
  expect(state.holds[0]).toEqual(state.holds[1])
})

for (const role of ['PROVIDER', 'ADMIN'])
  test(`${role} explicitly completes an ended confirmed booking`, async ({ page }) => {
    const state = await setup(page, { role, status: 'CONFIRMED' })
    await page.goto(role === 'ADMIN' ? `/admin/bookings/${bookingId}` : `/bookings/${bookingId}`)
    await page.getByRole('button', { name: 'Hoàn tất lượt đặt', exact: true }).click()
    expect(state.completed).toBe(0)
    await page.getByRole('button', { name: 'Xác nhận hoàn tất', exact: true }).click()
    await expect(page.getByText('Đã hoàn tất', { exact: true }).first()).toBeVisible()
    expect(state.completed).toBe(1)
  })

test('customer cannot invoke completion', async ({ page }) => {
  const state = await setup(page, { status: 'CONFIRMED' })
  await page.goto(`/bookings/${bookingId}`)
  await expect(page.getByRole('button', { name: 'Hoàn tất lượt đặt', exact: true })).toHaveCount(0)
  expect(state.completed).toBe(0)
})

test('admin reconciliation acknowledges processing without claiming a successful settlement', async ({
  page,
}) => {
  const state = await setup(page, { role: 'ADMIN' })
  state.payment.status = 'PENDING'
  state.payment.settledAt = null as unknown as string
  state.payment.attempts[0].status = 'UNKNOWN'
  await page.goto(`/admin/payments/${paymentId}`)
  await page
    .getByRole('button', { name: 'Đối soát thanh toán', exact: true })
    .evaluate((element) => {
      ;(element as HTMLButtonElement).click()
      ;(element as HTMLButtonElement).click()
    })
  await expect(page.getByText(/Đã gửi yêu cầu đối soát/)).toBeVisible()
  expect(state.reconciled).toBe(1)
  await expect(
    page.getByRole('button', { name: 'Đối soát thanh toán', exact: true }),
  ).toBeDisabled()
  await expect(page.getByText('Đã thanh toán', { exact: true })).toHaveCount(0)
})

test('refund creation preserves its key and body after a lost response and reload', async ({
  page,
}) => {
  const state = await setup(page, { role: 'ADMIN', createLost: true })
  await page.goto(`/admin/payments/${paymentId}`)
  await page.getByRole('button', { name: 'Tạo yêu cầu hoàn tiền', exact: true }).click()
  await page.getByLabel('Giao dịch đã thu', { exact: true }).selectOption(receiptId)
  await page.getByLabel('Số tiền hoàn (đ)', { exact: true }).fill('200000')
  await page.getByLabel('Lý do hoàn tiền', { exact: true }).fill('Khách thay đổi kế hoạch')
  await page.getByRole('button', { name: 'Xác nhận tạo yêu cầu', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Kiểm tra lại yêu cầu hoàn tiền' })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Số tiền hoàn (đ)', { exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Kiểm tra lại yêu cầu hoàn tiền' }).click()
  await expect(page).toHaveURL(`/admin/refunds/${refundId}`)
  expect(state.creates).toHaveLength(2)
  expect(state.creates[0]).toEqual(state.creates[1])
})

test('provider cannot complete a booking before its last slot has ended', async ({ page }) => {
  const state = await setup(page, { role: 'PROVIDER', status: 'CONFIRMED' })
  state.booking.slots[0].endAt = '2030-01-02T02:00:00Z'
  await page.goto(`/bookings/${bookingId}`)
  await expect(page.getByRole('button', { name: 'Hoàn tất lượt đặt', exact: true })).toBeDisabled()
  expect(state.completed).toBe(0)
})

test('refund creation blocks amounts exceeding the receipt budget', async ({ page }) => {
  const state = await setup(page, { role: 'ADMIN', refundStatus: 'REQUESTED' })
  await page.goto(`/admin/payments/${paymentId}`)
  await page.getByRole('button', { name: 'Tạo yêu cầu hoàn tiền', exact: true }).click()
  await page.getByLabel('Giao dịch đã thu', { exact: true }).selectOption(receiptId)
  await expect(page.getByText('150.000 ₫', { exact: true })).toBeVisible()
  await page.getByLabel('Số tiền hoàn (đ)', { exact: true }).fill('200000')
  await page.getByLabel('Lý do hoàn tiền', { exact: true }).fill('Hoàn phần còn lại')
  await page.getByRole('button', { name: 'Xác nhận tạo yêu cầu', exact: true }).click()
  expect(
    await page
      .getByLabel('Số tiền hoàn (đ)', { exact: true })
      .evaluate((element) => (element as HTMLInputElement).validity.rangeOverflow),
  ).toBe(true)
  expect(state.creates).toHaveLength(0)
})

test('admin starts and completes a manual refund with S3 evidence and the latest version', async ({
  page,
}) => {
  const state = await setup(page, { role: 'ADMIN', refundStatus: 'REQUESTED' })
  await page.goto(`/admin/refunds/${refundId}`)
  await page.getByRole('button', { name: 'Bắt đầu xử lý', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận xử lý', exact: true }).click()
  await page.getByLabel('Mã chuyển tiền', { exact: true }).fill('TRANSFER-2030')
  await page.getByLabel('Ghi chú nội bộ', { exact: true }).fill('Đã chuyển tiền cho khách')
  await page.getByLabel('Chọn ảnh PNG hoặc JPEG').setInputFiles({
    name: 'evidence.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB0kAAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await page.getByRole('button', { name: 'Tải ảnh lên', exact: true }).click()
  await expect(page.getByText(/Đã tải chứng từ/)).toBeVisible()
  await page.getByLabel('Tôi xác nhận đã chuyển tiền cho khách').check()
  await page.getByRole('button', { name: 'Xác nhận hoàn tất hoàn tiền', exact: true }).click()
  await expect(page.getByText('Đã hoàn tiền', { exact: true })).toBeVisible()
  expect(state.uploads[0]).toMatchObject({ purpose: 'REFUND_EVIDENCE', resourceId: refundId })
  expect(state.completions[0].body).toEqual({
    version: 1,
    refundReference: 'TRANSFER-2030',
    evidenceAssetId: evidenceId,
    adminNote: 'Đã chuyển tiền cho khách',
  })
})

test('completion retry after reload replays the exact financial operation', async ({ page }) => {
  const state = await setup(page, {
    role: 'ADMIN',
    refundStatus: 'PROCESSING',
    completionLost: true,
  })
  await page.goto(`/admin/refunds/${refundId}`)
  await page.getByLabel('Mã chuyển tiền', { exact: true }).fill('BANK-REF')
  await page.getByLabel('Tôi xác nhận đã chuyển tiền cho khách').check()
  await page.getByRole('button', { name: 'Xác nhận hoàn tất hoàn tiền', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Kiểm tra lại kết quả hoàn tiền' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Kiểm tra lại kết quả hoàn tiền' }).click()
  await expect(page.getByText('Đã hoàn tiền', { exact: true })).toBeVisible()
  expect(state.completions).toHaveLength(2)
  expect(state.completions[0]).toEqual(state.completions[1])
})

for (const action of ['rejection', 'cancellation'])
  test(`admin refund ${action} requires a reason and handles a version conflict`, async ({
    page,
  }) => {
    const state = await setup(page, {
      role: 'ADMIN',
      refundStatus: 'REQUESTED',
      versionConflict: true,
    })
    await page.goto(`/admin/refunds/${refundId}`)
    await page
      .getByRole('button', {
        name: action === 'rejection' ? 'Từ chối yêu cầu' : 'Hủy yêu cầu hoàn tiền',
        exact: true,
      })
      .click()
    await page.getByLabel('Lý do quyết định').fill('Lý do quản trị')
    const submit = page.getByRole('button', {
      name: action === 'rejection' ? 'Xác nhận từ chối' : 'Xác nhận hủy hoàn tiền',
      exact: true,
    })
    await submit.click()
    await expect(page.getByRole('alert')).toContainText('được người khác cập nhật')
    await submit.click()
    await expect(
      page.getByText(action === 'rejection' ? 'Đã từ chối' : 'Đã hủy yêu cầu', { exact: true }),
    ).toBeVisible()
    expect(state.decisions).toEqual(['conflict', action])
  })

test('refund filters are sent precisely and invalid IDs never trigger a broader list', async ({
  page,
}) => {
  const state = await setup(page, { role: 'ADMIN', refundStatus: 'REQUESTED' })
  await page.goto(`/admin/refunds?paymentId=${paymentId}&status=REQUESTED`)
  await expect(page.getByRole('link', { name: 'Xem và xử lý hoàn tiền' })).toBeVisible()
  await page.goto('/admin/refunds?paymentId=invalid')
  await expect(page.getByRole('alert')).toContainText('Bộ lọc chưa hợp lệ')
  expect(state.refundReads.length).toBeGreaterThan(0)
  expect(
    state.refundReads.every(
      (query) =>
        new URLSearchParams(query).get('paymentId') === paymentId &&
        new URLSearchParams(query).get('status') === 'REQUESTED',
    ),
  ).toBe(true)
})

for (const role of ['CUSTOMER', 'PROVIDER'])
  test(`${role} cannot use admin financial operations`, async ({ page }) => {
    const state = await setup(page, { role })
    await page.goto(`/payments/${paymentId}`)
    await expect(
      page.getByRole('button', { name: 'Đối soát thanh toán', exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: 'Tạo yêu cầu hoàn tiền', exact: true }),
    ).toHaveCount(0)
    await page.goto('/admin/refunds')
    await expect(page).toHaveURL(/\/403$/)
    expect(state.seen.some((item) => item.includes('/payments/refunds'))).toBe(false)
  })

test('notification dropdown stays on the current page until a notification is selected', async ({
  page,
}) => {
  const state = await setup(page)
  await page.goto('/bookings')
  const bell = page.getByRole('button', { name: 'Thông báo, 21 chưa đọc', exact: true })
  await bell.click()
  const dropdown = page.getByRole('dialog', { name: 'Thông báo', exact: true })
  await expect(dropdown).toBeVisible()
  await expect(page).toHaveURL('/bookings')
  await dropdown
    .getByRole('button', { name: 'Đánh dấu đã đọc: Đặt sân thành công 1', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: 'Thông báo, 20 chưa đọc', exact: true }),
  ).toBeVisible()
  await expect(page).toHaveURL('/bookings')
  await dropdown.getByRole('button', { name: 'Trang thông báo sau', exact: true }).click()
  await expect(dropdown.getByText('Đặt sân thành công 21', { exact: true })).toBeVisible()
  await dropdown.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true }).click()
  await expect(dropdown.getByText('0 thông báo chưa đọc', { exact: true })).toBeVisible()
  await dropdown.getByRole('button', { name: /^Đặt sân thành công 21/ }).click()
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
  await expect(dropdown).toHaveCount(0)
  expect(state.notices.every((item) => item.readAt)).toBe(true)
})

test('SSE keeps the admin dropdown current and opens notification details inside its workspace', async ({
  page,
}) => {
  const state = await setup(page, { role: 'ADMIN', stream: true })
  await page.goto(`/admin/payments/${paymentId}`)
  await page.getByRole('button', { name: /^Thông báo/ }).click()
  const dropdown = page.getByRole('dialog', { name: 'Thông báo', exact: true })
  await expect(dropdown.getByText('Thông báo vừa nhận từ hệ thống', { exact: true })).toBeVisible()
  await expect.poll(() => state.reads).toBeGreaterThan(1)
  await expect.poll(() => state.streams).toBeGreaterThan(1)
  await dropdown.getByRole('button', { name: /^Thông báo vừa nhận từ hệ thống/ }).click()
  await expect(page).toHaveURL(`/admin/bookings/${bookingId}`)
  await expect(dropdown).toHaveCount(0)
})

test('notification dropdown supports Escape, outside clicks and lazy loading without navigation', async ({
  page,
}) => {
  const state = await setup(page)
  await page.goto('/bookings')
  const bell = page.getByRole('button', { name: /^Thông báo/ })
  const dropdown = page.getByRole('dialog', { name: 'Thông báo', exact: true })
  await expect(bell).toBeVisible()
  expect(state.seen.some((call) => call === 'GET /api/v1/notifications')).toBe(false)
  await bell.focus()
  await page.keyboard.press('Enter')
  await expect(dropdown).toBeVisible()
  await expect(page).toHaveURL('/bookings')
  await page.keyboard.press('Escape')
  await expect(dropdown).toHaveCount(0)
  await expect(bell).toBeFocused()
  await bell.click()
  await expect(dropdown).toBeVisible()
  await page.locator('.site-header').click({ position: { x: 4, y: 4 } })
  await expect(dropdown).toHaveCount(0)
  await expect(page).toHaveURL('/bookings')
})

test('failed notification reads stay in the dropdown and can be retried', async ({ page }) => {
  const state = await setup(page)
  let failed = false
  await page.route(`**/api/v1/notifications/${state.notices[0].id}/read`, (route) => {
    if (failed) return route.fallback()
    failed = true
    return route.fulfill({
      status: 503,
      json: { code: 'UNAVAILABLE', message: 'Chưa đánh dấu được thông báo.' },
    })
  })
  await page.goto('/bookings')
  await page.getByRole('button', { name: /^Thông báo/ }).click()
  const dropdown = page.getByRole('dialog', { name: 'Thông báo', exact: true })
  const item = dropdown.getByRole('button', { name: /^Đặt sân thành công 1 / })
  await item.click()
  await expect(dropdown.getByRole('alert')).toContainText('Chưa đánh dấu được')
  await expect(page).toHaveURL('/bookings')
  await item.click()
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
})

test('closing the dropdown revokes navigation from a late notification read', async ({ page }) => {
  const state = await setup(page)
  let started = false
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(`**/api/v1/notifications/${state.notices[0].id}/read`, async (route) => {
    started = true
    await gate
    state.notices[0].readAt = createdAt
    return route.fulfill({ json: envelope(state.notices[0]) })
  })
  await page.goto('/bookings')
  await page.getByRole('button', { name: /^Thông báo/ }).click()
  const dropdown = page.getByRole('dialog', { name: 'Thông báo', exact: true })
  await dropdown.getByRole('button', { name: /^Đặt sân thành công 1 / }).click()
  await expect.poll(() => started).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dropdown).toHaveCount(0)
  release()
  await expect(
    page.getByRole('button', { name: 'Thông báo, 20 chưa đọc', exact: true }),
  ).toBeVisible()
  await expect(page).toHaveURL('/bookings')
})

test('completed booking supports review create, edit and one-time deletion', async ({ page }) => {
  const state = await setup(page, { status: 'COMPLETED' })
  await page.goto(`/bookings/${bookingId}`)
  await page.getByLabel('Nhận xét', { exact: true }).fill('Sân sạch, đủ ánh sáng.')
  await page.getByRole('button', { name: 'Gửi đánh giá', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Cập nhật đánh giá', exact: true })).toBeVisible()
  await page.getByLabel('Số sao', { exact: true }).selectOption('4')
  await page.getByLabel('Nhận xét', { exact: true }).fill('Trải nghiệm tốt.')
  await page.getByRole('button', { name: 'Cập nhật đánh giá', exact: true }).click()
  await expect.poll(() => state.review?.review.comment).toBe('Trải nghiệm tốt.')
  await page.getByRole('button', { name: 'Xóa đánh giá', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận xóa đánh giá', exact: true }).click()
  await expect(page.getByText(/Mỗi lượt đặt chỉ được đánh giá một lần/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Gửi đánh giá', exact: true })).toHaveCount(0)
  expect(state.deletedReview).toBe(true)
})

test('the owning provider can reply to a public court review', async ({ page }) => {
  const state = await setup(page, { role: 'PROVIDER' })
  state.review = {
    review: {
      id: reviewId,
      courtId,
      stars: 5,
      comment: 'Sân tốt.',
      reply: null,
      createdAt,
      version: 0,
    },
    hidden: false,
    reason: null,
  }
  await page.goto(`/courts/${courtId}?date=2030-01-02`)
  await page.getByRole('button', { name: 'Trả lời đánh giá', exact: true }).click()
  await page.getByLabel('Phản hồi của chủ sân', { exact: true }).fill('Cảm ơn bạn đã ghé sân.')
  await page.getByRole('button', { name: 'Gửi phản hồi', exact: true }).click()
  await expect(
    page.getByText('Phản hồi của chủ sân: Cảm ơn bạn đã ghé sân.', { exact: true }),
  ).toBeVisible()
})

test('a created booking can be continued from its floating reminder after leaving and reloading', async ({
  page,
}) => {
  const state = await setup(page)
  state.payment.status = 'PENDING'
  state.payment.canResumeCheckout = true
  state.payment.attempts[0].status = 'PREPARED'
  await page.goto(`/courts/${courtId}?date=2030-01-02`)
  await page.getByRole('button', { name: /^08:00 –/ }).click()
  await page.getByRole('button', { name: 'Đặt sân', exact: true }).click()
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
  await expect(page.getByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' })).toHaveCount(0)
  await page
    .getByRole('navigation', { name: 'Điều hướng chính' })
    .getByRole('link', { name: 'Lịch đặt của tôi', exact: true })
    .click()
  const reminder = page.getByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' })
  await expect(reminder).toContainText('BK-WORKFLOW')
  await page.reload()
  await expect(reminder).toBeVisible()
  await expect(reminder.getByLabel('Thời gian còn lại để thanh toán')).toHaveText('30:00')
  await reminder.getByRole('button', { name: 'Thu gọn lời nhắc đặt sân' }).click()
  await expect(reminder.getByText('Bạn có lượt đặt chưa thanh toán')).toHaveCount(0)
  await reminder.getByRole('button', { name: 'Mở lời nhắc đặt sân' }).click()
  await reminder.getByRole('link', { name: 'Tiếp tục', exact: true }).click()
  await expect(page).toHaveURL(`/bookings/${bookingId}`)
  await expect(reminder).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true })).toBeVisible()
  expect(state.holds).toHaveLength(1)
})

for (const status of ['CONFIRMED', 'CANCELLED', 'EXPIRED', 'COMPLETED'])
  test(`the floating reminder disappears after the booking becomes ${status}`, async ({ page }) => {
    const state = await setup(page)
    await page.goto('/bookings')
    const reminder = page.getByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' })
    await expect(reminder).toBeVisible()
    state.booking.status = status
    await page.evaluate(() => {
      window.dispatchEvent(new Event('offline'))
      window.dispatchEvent(new Event('online'))
    })
    await expect(reminder).toHaveCount(0)
  })

test('the reminder stops at the payment deadline without changing backend booking status', async ({
  page,
}) => {
  const state = await setup(page)
  await page.goto('/bookings')
  const reminder = page.getByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' })
  await expect(reminder).toBeVisible()
  await page.clock.setFixedTime(new Date('2030-01-01T01:00:01Z'))
  await expect(reminder).toHaveCount(0)
  expect(state.booking.status).toBe('HELD')
})

for (const width of [390, 1280])
  test(`pending reminder fits the ${width}px viewport and logout removes it`, async ({
    page,
  }, info) => {
    await setup(page)
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/bookings')
    const reminder = page.getByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' })
    await expect(reminder).toBeVisible()
    const box = (await reminder.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    expect(box.y + box.height).toBeLessThanOrEqual(900)
    await page.screenshot({ path: info.outputPath(`pending-reminder-${width}.png`) })
    if (width < 1101)
      await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click()
    await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
    await expect(reminder).toHaveCount(0)
  })

for (const width of [390, 1280])
  test(`notifications and refund processing fit a ${width}px screen`, async ({ page }, info) => {
    await setup(page, { role: 'ADMIN', refundStatus: 'PROCESSING' })
    await page.setViewportSize({ width, height: 900 })
    for (const path of [`/admin/refunds/${refundId}`, `/admin/payments/${paymentId}`]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
      await page.screenshot({
        path: info.outputPath(`${path.split('/')[2]}-${width}.png`),
        fullPage: true,
      })
    }
    await page.getByRole('button', { name: /^Thông báo/ }).click()
    const dropdown = page.getByRole('dialog', { name: 'Thông báo', exact: true })
    await expect(dropdown.getByText('Đặt sân thành công 1', { exact: true })).toBeVisible()
    const box = (await dropdown.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    expect(box.y + box.height).toBeLessThanOrEqual(900)
    await page.screenshot({ path: info.outputPath(`notification-dropdown-${width}.png`) })
    await page.keyboard.press('Escape')
    await expect(dropdown).toHaveCount(0)
  })
