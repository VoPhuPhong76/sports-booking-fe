import { type ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bookingsApi } from '@/features/bookings/api'
import { bookingKeys } from '@/features/bookings/keys'
import {
  useBooking,
  useBookings,
  useCancelBooking,
  useCreateBooking,
  useMyBookings,
} from '@/features/bookings/queries'
import type { Booking, CreateBookingHoldRequest } from '@/features/bookings/types'
import { paymentsApi } from '@/features/payments/api'
import { paymentKeys } from '@/features/payments/keys'
import {
  useBookingPayments,
  useCreatePayment,
  usePayment,
  usePayments,
  useResumeCheckout,
} from '@/features/payments/queries'
import type { PaymentCheckoutResponse } from '@/features/payments/types'
import { session } from '@/shared/auth/session'
import type { TokenResponse } from '@/shared/auth/types'
import { env } from '@/shared/config/env'

const tokens: TokenResponse = {
  accessToken: 'access-a',
  refreshToken: 'refresh-a',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'customer@example.com',
    fullName: 'Customer',
    phone: null,
    status: 'ACTIVE',
    roles: ['CUSTOMER'],
    permissions: [],
  },
}
const otherTokens: TokenResponse = {
  ...tokens,
  accessToken: 'access-b',
  user: { ...tokens.user, id: '22222222-2222-4222-8222-222222222222' },
}
const selection: CreateBookingHoldRequest = {
  courtId: 'court-id',
  slots: [{ date: '2026-11-06', startTime: '08:00', endTime: '09:00' }],
}
const booking: Booking = {
  id: 'booking-id',
  bookingCode: 'BK-example',
  customerId: tokens.user.id,
  totalAmount: 100000,
  currency: 'VND',
  status: 'HELD',
  holdExpiresAt: '2026-11-05T03:10:00Z',
  confirmedAt: null,
  cancelledBy: null,
  cancelledAt: null,
  cancellationReason: null,
  completedAt: null,
  version: 0,
  createdAt: '2026-11-05T03:00:00Z',
  slots: [],
}
const checkout: PaymentCheckoutResponse = {
  paymentId: 'payment-id',
  attemptId: 'attempt-id',
  status: 'PENDING',
  amount: 100000,
  currency: 'VND',
  expiresAt: booking.holdExpiresAt,
  checkout: {
    action: 'https://pay-sandbox.sepay.vn/v1/checkout/init',
    method: 'POST',
    fields: [
      { name: 'order_amount', value: '100000' },
      { name: 'order_description', value: 'Thanh toan A+B, san & gio' },
      { name: 'signature', value: 'signed+/=' },
    ],
  },
}

const envelope = (data: unknown) =>
  Response.json({ code: 'SUCCESS', message: 'OK', data, timestamp: '', path: '' })
const conflict = () =>
  Response.json(
    { status: 409, code: 'PAYMENT_OUTCOME_UNKNOWN', message: 'Needs review' },
    { status: 409 },
  )

let client: QueryClient
function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

beforeEach(() => {
  session.clear()
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      // Feature mutations must override retry even if application defaults change.
      mutations: { retry: 2, retryDelay: 0 },
    },
  })
})

afterEach(() => {
  act(() => {
    client.clear()
    session.clear()
  })
  vi.unstubAllGlobals()
})

describe('booking/payment HTTP contracts', () => {
  it('preserves the booking payload and idempotency key across an auth refresh', async () => {
    session.apply(tokens)
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        return envelope({ ...tokens, accessToken: 'refreshed-access' })
      }
      if (new Headers(init.headers).get('Authorization') !== 'Bearer refreshed-access') {
        return Response.json({ code: 'TOKEN_INVALID', message: 'Expired' }, { status: 401 })
      }
      return envelope(booking)
    })
    vi.stubGlobal('fetch', fetcher)

    expect(await bookingsApi.create(selection, 'stable-hold-key')).toEqual(booking)
    const calls = fetcher.mock.calls.filter(([url]) => url === env.apiBaseUrl + '/bookings')
    expect(calls).toHaveLength(2)
    for (const [, init] of calls) {
      expect(init.method).toBe('POST')
      expect(new Headers(init.headers).get('Idempotency-Key')).toBe('stable-hold-key')
      expect(JSON.parse(init.body as string)).toEqual(selection)
    }
  })

  it('sends an empty JSON object by default and preserves the signed form verbatim', async () => {
    session.apply(tokens)
    const fetcher = vi.fn().mockImplementation(async () => envelope(checkout))
    vi.stubGlobal('fetch', fetcher)

    expect(await paymentsApi.create('booking/id', 'stable-payment-key')).toEqual(checkout)
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(env.apiBaseUrl + '/bookings/booking%2Fid/payments')
    expect(init.body).toBe('{}')
    expect(new Headers(init.headers).get('Idempotency-Key')).toBe('stable-payment-key')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer access-a')

    await paymentsApi.create('booking/id', 'method-key', { paymentMethod: 'NAPAS_BANK_TRANSFER' })
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({
      paymentMethod: 'NAPAS_BANK_TRANSFER',
    })
  })

  it('encodes filters without dropping page zero or changing timestamp offsets', async () => {
    const fetcher = vi.fn().mockImplementation(async () =>
      envelope({
        items: [],
        pagination: {
          page: 0,
          size: 20,
          totalElements: 0,
          totalPages: 0,
          hasNext: false,
          hasPrevious: false,
        },
      }),
    )
    vi.stubGlobal('fetch', fetcher)
    await bookingsApi.mine({ status: 'HELD', date: '2026-11-06', page: 0, size: 20 })
    await bookingsApi.list({ courtId: 'court/id', customerId: '', page: 0 })
    await paymentsApi.list({
      bookingId: 'booking/id',
      status: 'PENDING',
      from: '2026-11-05T08:00:00+07:00',
      to: undefined,
      page: 0,
    })
    const urls = fetcher.mock.calls.map(([url]) => new URL(url, 'http://localhost'))
    expect(urls[0].pathname).toBe('/api/v1/bookings/me')
    expect(urls[0].searchParams.get('page')).toBe('0')
    expect(urls[0].searchParams.get('date')).toBe('2026-11-06')
    expect(urls[1].searchParams.get('courtId')).toBe('court/id')
    expect(urls[1].searchParams.has('customerId')).toBe(false)
    expect(urls[2].searchParams.get('from')).toBe('2026-11-05T08:00:00+07:00')
    expect(urls[2].searchParams.has('to')).toBe(false)
    expect(urls[2].searchParams.get('page')).toBe('0')
  })

  it('sends the cancellation version and resumes checkout without a body or new key', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(envelope(booking))
      .mockResolvedValueOnce(envelope(checkout))
    vi.stubGlobal('fetch', fetcher)
    await bookingsApi.cancel('booking/id', { version: 7, reason: 'Đổi lịch' })
    await paymentsApi.resumeCheckout('payment/id')
    const [cancelUrl, cancelInit] = fetcher.mock.calls[0] as [string, RequestInit]
    expect(cancelUrl).toBe(env.apiBaseUrl + '/bookings/booking%2Fid/cancellations')
    expect(JSON.parse(cancelInit.body as string)).toEqual({ version: 7, reason: 'Đổi lịch' })
    const [resumeUrl, resumeInit] = fetcher.mock.calls[1] as [string, RequestInit]
    expect(resumeUrl).toBe(env.apiBaseUrl + '/payments/payment%2Fid/checkout')
    expect(resumeInit.method).toBe('POST')
    expect(resumeInit.body).toBeUndefined()
    expect(new Headers(resumeInit.headers).has('Idempotency-Key')).toBe(false)
    expect(new Headers(resumeInit.headers).has('Content-Type')).toBe(false)
  })

  it('allows an empty payment list, forwards abort signals and keeps structured conflicts', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(envelope([])).mockResolvedValueOnce(conflict())
    vi.stubGlobal('fetch', fetcher)
    const controller = new AbortController()
    expect(await paymentsApi.forBooking('booking-id', controller.signal)).toEqual([])
    controller.abort()
    expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true)
    await expect(paymentsApi.resumeCheckout('payment-id')).rejects.toMatchObject({
      status: 409,
      code: 'PAYMENT_OUTCOME_UNKNOWN',
    })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})

describe('booking/payment query ownership and mutations', () => {
  it('does not query private data before authentication or with missing resource IDs', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    const hook = renderHook(
      () => [
        useMyBookings(),
        useBookings(),
        useBooking(''),
        usePayments(),
        usePayment(''),
        useBookingPayments(''),
      ],
      { wrapper: Wrapper },
    )
    expect(hook.result.current.every((query) => query.fetchStatus === 'idle')).toBe(true)
    await expect(hook.result.current[2].refetch({ throwOnError: true })).rejects.toMatchObject({
      code: 'AUTHENTICATION_REQUIRED',
    })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('keeps customer and provider booking lists behind their respective roles', () => {
    session.apply(tokens)
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    const managed = renderHook(() => useBookings(), { wrapper: Wrapper })
    expect(managed.result.current.fetchStatus).toBe('idle')
    managed.unmount()
    act(() => {
      session.apply({ ...tokens, user: { ...tokens.user, roles: ['PROVIDER'] } })
    })
    const mine = renderHook(() => useMyBookings(), { wrapper: Wrapper })
    expect(mine.result.current.fetchStatus).toBe('idle')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('uses a different cache entry when the signed-in account changes', async () => {
    session.apply(tokens)
    const fetcher = vi.fn(async (_url: string, init: RequestInit) =>
      envelope({
        ...booking,
        customerId:
          new Headers(init.headers).get('Authorization') === 'Bearer access-a'
            ? tokens.user.id
            : otherTokens.user.id,
      }),
    )
    vi.stubGlobal('fetch', fetcher)
    const hook = renderHook(() => useBooking(booking.id), { wrapper: Wrapper })
    await waitFor(() => expect(hook.result.current.data?.customerId).toBe(tokens.user.id))
    act(() => {
      session.apply(otherTokens)
    })
    await waitFor(() => expect(hook.result.current.data?.customerId).toBe(otherTokens.user.id))
    expect(client.getQueryData(bookingKeys.detail(tokens.user.id, booking.id))).toMatchObject({
      customerId: tokens.user.id,
    })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('invalidates related bookings and payments only for the initiating account', async () => {
    session.apply(tokens)
    const ownBooking = bookingKeys.detail(tokens.user.id, booking.id)
    const ownPayments = paymentKeys.forBooking(tokens.user.id, booking.id)
    const otherPayments = paymentKeys.list(otherTokens.user.id, {})
    client.setQueryData(ownBooking, booking)
    client.setQueryData(ownPayments, [])
    client.setQueryData(otherPayments, { items: [] })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => envelope(checkout)),
    )
    const hook = renderHook(() => useCreatePayment(), { wrapper: Wrapper })
    await act(async () => {
      await hook.result.current.mutateAsync({
        bookingId: booking.id,
        idempotencyKey: 'payment-key',
      })
    })
    expect(client.getQueryState(ownBooking)?.isInvalidated).toBe(true)
    expect(client.getQueryState(ownPayments)?.isInvalidated).toBe(true)
    expect(client.getQueryState(otherPayments)?.isInvalidated).toBe(false)
    // A checkout payload is not a PaymentResponse and must not overwrite that cache.
    expect(client.getQueryData(ownPayments)).toEqual([])
  })

  it('does not automatically retry a payment conflict with a new key', async () => {
    session.apply(tokens)
    const fetcher = vi.fn().mockImplementation(async () => conflict())
    vi.stubGlobal('fetch', fetcher)
    const hook = renderHook(() => useCreatePayment(), { wrapper: Wrapper })
    await act(async () => {
      await expect(
        hook.result.current.mutateAsync({ bookingId: booking.id, idempotencyKey: 'same-key' }),
      ).rejects.toMatchObject({ code: 'PAYMENT_OUTCOME_UNKNOWN' })
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('rejects a late checkout result after switching accounts without invalidating new data', async () => {
    session.apply(tokens)
    let release: (response: Response) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        () =>
          new Promise<Response>((resolve) => {
            release = resolve
          }),
      ),
    )
    const otherKey = paymentKeys.list(otherTokens.user.id, {})
    client.setQueryData(otherKey, { items: [] })
    const hook = renderHook(() => useResumeCheckout(), { wrapper: Wrapper })
    let pending: Promise<unknown> = Promise.resolve()
    act(() => {
      pending = hook.result.current.mutateAsync('payment-id').catch((error: unknown) => error)
    })
    await waitFor(() => expect(hook.result.current.isPending).toBe(true))
    act(() => {
      session.apply(otherTokens)
    })
    await act(async () => {
      release(envelope(checkout))
      expect(await pending).toMatchObject({ code: 'SESSION_CHANGED' })
    })
    expect(client.getQueryState(otherKey)?.isInvalidated).toBe(false)
  })

  it('invalidates availability for the held court without affecting other courts', async () => {
    session.apply(tokens)
    const ownAvailability = ['court-availability', selection.courtId, '2026-11-06']
    const otherAvailability = ['court-availability', 'other-court', '2026-11-06']
    client.setQueryData(ownAvailability, { slots: [] })
    client.setQueryData(otherAvailability, { slots: [] })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(envelope(booking)))
    const create = renderHook(() => useCreateBooking(), { wrapper: Wrapper })
    await act(async () => {
      await create.result.current.mutateAsync({ request: selection, idempotencyKey: 'hold-key' })
    })
    expect(client.getQueryState(ownAvailability)?.isInvalidated).toBe(true)
    expect(client.getQueryState(otherAvailability)?.isInvalidated).toBe(false)
  })

  it('blocks anonymous mutations and invalidates payment eligibility and availability after cancellation', async () => {
    const fetcher = vi.fn().mockImplementation(async () =>
      envelope({
        ...booking,
        status: 'CANCELLED',
        slots: [
          {
            id: 'slot-id',
            courtId: selection.courtId,
            startAt: '2026-11-06T01:00:00Z',
            endAt: '2026-11-06T02:00:00Z',
            priceAmount: 100000,
            currency: 'VND',
            status: 'CANCELLED',
            version: 1,
          },
        ],
      }),
    )
    vi.stubGlobal('fetch', fetcher)
    const create = renderHook(() => useCreateBooking(), { wrapper: Wrapper })
    await act(async () => {
      await expect(
        create.result.current.mutateAsync({ request: selection, idempotencyKey: 'hold-key' }),
      ).rejects.toMatchObject({ code: 'AUTHENTICATION_REQUIRED' })
    })
    expect(fetcher).not.toHaveBeenCalled()
    act(() => {
      session.apply(tokens)
    })
    const paymentKey = paymentKeys.forBooking(tokens.user.id, booking.id)
    client.setQueryData(paymentKey, [])
    const availabilityKey = ['court-availability', selection.courtId, '2026-11-06']
    client.setQueryData(availabilityKey, { slots: [] })
    const cancel = renderHook(() => useCancelBooking(), { wrapper: Wrapper })
    await act(async () => {
      await cancel.result.current.mutateAsync({
        bookingId: booking.id,
        request: { version: booking.version, reason: 'Đổi lịch' },
      })
    })
    expect(client.getQueryState(paymentKey)?.isInvalidated).toBe(true)
    expect(client.getQueryState(availabilityKey)?.isInvalidated).toBe(true)
    expect(client.getQueryData(bookingKeys.detail(tokens.user.id, booking.id))).toMatchObject({
      status: 'CANCELLED',
    })
  })
})
