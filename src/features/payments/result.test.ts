import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Booking } from '@/features/bookings/types'
import { ApiError } from '@/shared/api/errors'
import { session } from '@/shared/auth/session'
import type { TokenResponse } from '@/shared/auth/types'
import { env } from '@/shared/config/env'
import { PaymentResultTimeout, readPaymentResult } from './result-query'
import { paymentResultId, paymentResultState } from './result-state'
import type { Payment } from './types'

const userId = '11111111-1111-4111-8111-111111111111'
const paymentId = '44444444-4444-4444-8444-444444444444'
const bookingId = '33333333-3333-4333-8333-333333333333'
const booking: Booking = {
  id: bookingId,
  bookingCode: 'BK-result',
  customerId: userId,
  status: 'PENDING_PAYMENT',
  totalAmount: 100000,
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
const payment: Payment = {
  id: paymentId,
  bookingId,
  amount: 100000,
  currency: 'VND',
  status: 'PENDING',
  expiresAt: booking.holdExpiresAt,
  settledAt: null,
  settledTransactionId: null,
  canResumeCheckout: true,
  createdAt: booking.createdAt,
  updatedAt: booking.createdAt,
  version: 0,
  attempts: [
    {
      id: 'attempt',
      attemptNumber: 1,
      provider: 'SEPAY',
      invoiceNumber: 'PAY-result',
      status: 'PREPARED',
      paymentMethod: null,
      providerOrderId: null,
      providerOrderStatus: null,
      amount: 100000,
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
const tokens: TokenResponse = {
  accessToken: 'access',
  refreshToken: 'refresh',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: userId,
    fullName: 'Customer',
    email: 'customer@example.com',
    phone: null,
    status: 'ACTIVE',
    roles: ['CUSTOMER'],
    permissions: [],
  },
}
const envelope = (data: unknown) =>
  Response.json({ code: 'SUCCESS', message: 'OK', data, timestamp: '', path: '' })

beforeEach(() => {
  session.clear()
  session.apply(tokens)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  session.clear()
})

describe('payment result interpretation', () => {
  it('requires a settled payment and a fulfilled booking for success', () => {
    expect(paymentResultState({ payment, booking, bookingError: null })).toBe('pending')
    expect(
      paymentResultState({
        payment: { ...payment, status: 'SUCCEEDED' },
        booking,
        bookingError: null,
      }),
    ).toBe('pending')
    expect(
      paymentResultState({
        payment,
        booking: { ...booking, status: 'CONFIRMED' },
        bookingError: null,
      }),
    ).toBe('pending')
    expect(
      paymentResultState({
        payment: { ...payment, status: 'SUCCEEDED' },
        booking: { ...booking, status: 'CONFIRMED' },
        bookingError: null,
      }),
    ).toBe('success')
    expect(
      paymentResultState({
        payment: { ...payment, attempts: [{ ...payment.attempts[0], status: 'SUCCEEDED' }] },
        booking,
        bookingError: null,
      }),
    ).toBe('pending')
  })

  it('separates collected money from a cancelled or expired booking', () => {
    for (const status of ['CANCELLED', 'EXPIRED'] as const) {
      expect(
        paymentResultState({
          payment: { ...payment, status: 'SUCCEEDED' },
          booking: { ...booking, status },
          bookingError: null,
        }),
      ).toBe('paid-unfulfilled')
    }
    expect(
      paymentResultState({
        payment,
        booking: { ...booking, status: 'CANCELLED' },
        bookingError: null,
      }),
    ).toBe('cancelled')
    expect(
      paymentResultState({
        payment,
        booking: { ...booking, status: 'EXPIRED' },
        bookingError: null,
      }),
    ).toBe('expired')
  })

  it('stops on explicit review but does not infer expiry from a local deadline', () => {
    expect(
      paymentResultState({
        payment: { ...payment, attempts: [{ ...payment.attempts[0], status: 'UNKNOWN' }] },
        booking,
        bookingError: null,
      }),
    ).toBe('review')
    expect(
      paymentResultState({
        payment,
        booking: { ...booking, holdExpiresAt: '2020-01-01T00:00:00Z' },
        bookingError: null,
      }),
    ).toBe('pending')
    expect(
      paymentResultState({
        payment: { ...payment, status: 'SUCCEEDED' },
        booking: null,
        bookingError: new Error('offline'),
      }),
    ).toBe('booking-unavailable')
  })

  it('accepts exactly one UUID and rejects missing, malformed or ambiguous IDs', () => {
    expect(paymentResultId([paymentId.toUpperCase()])).toBe(paymentId)
    for (const values of [
      [],
      [''],
      ['not-a-uuid'],
      [paymentId, paymentId],
      ['https://other.example'],
    ])
      expect(paymentResultId(values)).toBeNull()
  })
})

describe('bounded payment and booking reads', () => {
  it('reads the payment and its booking using one abort signal and authenticated requests', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(envelope(payment))
      .mockResolvedValueOnce(envelope(booking))
    vi.stubGlobal('fetch', fetcher)
    const result = await readPaymentResult(
      userId,
      paymentId,
      new AbortController().signal,
      Date.now() + 10000,
    )
    expect(result).toEqual({ payment, booking, bookingError: null })
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      `${env.apiBaseUrl}/payments/${paymentId}`,
      `${env.apiBaseUrl}/bookings/${bookingId}`,
    ])
    expect(new Headers(fetcher.mock.calls[1][1].headers).get('Authorization')).toBe('Bearer access')
  })

  it('retains the financial read when booking details fail', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(envelope({ ...payment, status: 'SUCCEEDED' }))
      .mockResolvedValueOnce(
        Response.json({ code: 'UNAVAILABLE', message: 'Unavailable' }, { status: 503 }),
      )
    vi.stubGlobal('fetch', fetcher)
    const result = await readPaymentResult(
      userId,
      paymentId,
      new AbortController().signal,
      Date.now() + 10000,
    )
    expect(result.payment.status).toBe('SUCCEEDED')
    expect(result.booking).toBeNull()
    expect(result.bookingError).toBeInstanceOf(ApiError)
  })

  it('aborts a hanging booking read at the shared deadline', async () => {
    vi.useFakeTimers()
    let bookSignal: AbortSignal | undefined
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      if (url.startsWith(env.apiBaseUrl + '/payments/')) return envelope(payment)
      bookSignal = init.signal as AbortSignal
      return new Promise<Response>((_resolve, reject) =>
        bookSignal?.addEventListener('abort', () => reject(bookSignal?.reason), { once: true }),
      )
    })
    vi.stubGlobal('fetch', fetcher)
    const result = readPaymentResult(
      userId,
      paymentId,
      new AbortController().signal,
      Date.now() + 1000,
    ).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(1001)
    expect(await result).toBeInstanceOf(PaymentResultTimeout)
    expect(bookSignal?.aborted).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('does not start requests after the deadline or for an already-cancelled round', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    await expect(
      readPaymentResult(userId, paymentId, new AbortController().signal, Date.now() - 1),
    ).rejects.toBeInstanceOf(PaymentResultTimeout)
    const controller = new AbortController()
    controller.abort()
    await expect(
      readPaymentResult(userId, paymentId, controller.signal, Date.now() + 10000),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('ends the window even if shared auth refresh has not completed', async () => {
    vi.useFakeTimers()
    let releaseRefresh: (response: Response) => void = () => {}
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith('/auth/refresh'))
        return new Promise<Response>((resolve) => {
          releaseRefresh = resolve
        })
      return Response.json({ code: 'TOKEN_INVALID', message: 'Expired' }, { status: 401 })
    })
    vi.stubGlobal('fetch', fetcher)
    const result = readPaymentResult(
      userId,
      paymentId,
      new AbortController().signal,
      Date.now() + 1000,
    ).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(1001)
    expect(await result).toBeInstanceOf(PaymentResultTimeout)
    releaseRefresh(envelope({ ...tokens, accessToken: 'refreshed-access' }))
    await vi.advanceTimersByTimeAsync(1)
    expect(
      fetcher.mock.calls.filter(([url]) => url.startsWith(env.apiBaseUrl + '/payments/')),
    ).toHaveLength(1)
    expect(fetcher.mock.calls.some(([url]) => url.startsWith(env.apiBaseUrl + '/bookings/'))).toBe(
      false,
    )
  })

  it('does not start the booking read after the account changes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        session.apply({ ...tokens, user: { ...tokens.user, id: 'other-customer' } })
        return envelope(payment)
      }),
    )
    await expect(
      readPaymentResult(userId, paymentId, new AbortController().signal, Date.now() + 10000),
    ).rejects.toMatchObject({ code: 'SESSION_CHANGED' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('rejects resource mismatches instead of showing another booking as confirmed', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(envelope(payment))
      .mockResolvedValueOnce(envelope({ ...booking, id: 'other-booking', status: 'CONFIRMED' }))
    vi.stubGlobal('fetch', fetcher)
    const result = await readPaymentResult(
      userId,
      paymentId,
      new AbortController().signal,
      Date.now() + 10000,
    )
    expect(result.booking).toBeNull()
    expect(result.bookingError).toMatchObject({ code: 'INVALID_RESPONSE' })
    fetcher.mockResolvedValueOnce(envelope({ ...payment, id: 'other-payment' }))
    await expect(
      readPaymentResult(userId, paymentId, new AbortController().signal, Date.now() + 10000),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })
})
