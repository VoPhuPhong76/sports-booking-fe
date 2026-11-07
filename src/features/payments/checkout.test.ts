import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Booking } from '@/features/bookings/types'
import { assertCheckoutCurrent, checkoutAction } from './checkout-policy'
import { getCheckoutOperation, readCheckoutOperation } from './checkout-operation'
import { clearSePayForms, submitSePayForm } from './sepay-form'
import type { Payment, PaymentCheckoutResponse } from './types'

const now = Date.parse('2026-11-05T00:30:00Z')
const booking: Booking = {
  id: 'booking-id',
  bookingCode: 'BK-test',
  customerId: 'customer-a',
  totalAmount: 100000,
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
  slots: [],
}
const payment: Payment = {
  id: 'payment-id',
  bookingId: booking.id,
  amount: 100000,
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
      id: 'attempt-id',
      attemptNumber: 1,
      provider: 'SEPAY',
      invoiceNumber: 'PAY-test',
      providerOrderId: null,
      providerOrderStatus: null,
      paymentMethod: null,
      amount: 100000,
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
const checkout: PaymentCheckoutResponse = {
  paymentId: payment.id,
  attemptId: 'attempt-id',
  amount: booking.totalAmount,
  currency: 'VND',
  status: 'PENDING',
  expiresAt: booking.holdExpiresAt,
  checkout: {
    action: 'https://pay-sandbox.sepay.vn/v1/checkout/init',
    method: 'POST',
    fields: [
      { name: 'order_amount', value: '100000' },
      { name: 'order_description', value: ' Sân A+B, giờ & sân ' },
      { name: 'signature', value: 'signed+/=' },
    ],
  },
}

beforeEach(() => sessionStorage.clear())
afterEach(() => {
  clearSePayForms()
  vi.restoreAllMocks()
})

describe('checkout eligibility and late responses', () => {
  it('creates an initial attempt, resumes an active checkout and only retries verified failures', () => {
    expect(checkoutAction(booking, [], now)).toEqual({ kind: 'create', previousAttemptId: null })
    expect(checkoutAction(booking, [payment], now)).toEqual({
      kind: 'resume',
      paymentId: payment.id,
    })
    const failed: Payment = {
      ...payment,
      canResumeCheckout: false,
      attempts: [
        {
          ...payment.attempts[0],
          status: 'FAILED',
          providerOrderId: 'order',
          providerOrderStatus: 'DECLINED',
        },
      ],
    }
    expect(checkoutAction(booking, [failed], now)).toEqual({
      kind: 'create',
      previousAttemptId: 'attempt-id',
    })
    expect(
      checkoutAction(
        booking,
        [{ ...failed, attempts: [{ ...failed.attempts[0], providerOrderId: null }] }],
        now,
      ).kind,
    ).toBe('blocked')
  })

  it.each(['CONFIRMED', 'CANCELLED', 'EXPIRED', 'COMPLETED'] as const)(
    'blocks a %s booking even if payment says it can resume',
    (status) => {
      expect(checkoutAction({ ...booking, status }, [payment], now).kind).toBe('blocked')
    },
  )

  it('blocks elapsed deadlines, unknown outcomes and review transactions', () => {
    expect(checkoutAction(booking, [payment], Date.parse(booking.holdExpiresAt)).kind).toBe(
      'blocked',
    )
    expect(
      checkoutAction(
        booking,
        [{ ...payment, attempts: [{ ...payment.attempts[0], status: 'UNKNOWN' }] }],
        now,
      ).kind,
    ).toBe('blocked')
    const reviewed: Payment = {
      ...payment,
      transactions: [
        {
          id: 'receipt-id',
          paymentId: payment.id,
          paymentAttemptId: 'attempt-id',
          provider: 'SEPAY',
          providerTransactionId: 'transaction-id',
          providerTransactionReference: null,
          transactionType: 'PAYMENT',
          providerStatus: 'APPROVED',
          paymentMethod: null,
          amount: 100000,
          currency: 'VND',
          occurredAt: null,
          receivedAt: booking.createdAt,
          resolutionStatus: 'REVIEW_REQUIRED',
          resolutionReason: 'LATE_PAYMENT',
          resolvedBy: null,
          resolvedAt: null,
          version: 0,
        },
      ],
    }
    expect(checkoutAction(booking, [reviewed], now).kind).toBe('blocked')
  })

  it('rechecks deadline, settlement and changed snapshots immediately before handoff', () => {
    expect(() => assertCheckoutCurrent(checkout, booking, [payment], now)).not.toThrow()
    expect(() =>
      assertCheckoutCurrent(checkout, booking, [payment], Date.parse(booking.holdExpiresAt)),
    ).toThrow(expect.objectContaining({ code: 'PAYMENT_EXPIRED' }))
    expect(() =>
      assertCheckoutCurrent(checkout, booking, [{ ...payment, status: 'SUCCEEDED' }], now),
    ).toThrow(expect.objectContaining({ code: 'PAYMENT_ALREADY_SUCCEEDED' }))
    expect(() =>
      assertCheckoutCurrent(checkout, { ...booking, totalAmount: 200000 }, [payment], now),
    ).toThrow(expect.objectContaining({ code: 'PAYMENT_BOOKING_CHANGED' }))
  })
})

describe('checkout idempotency', () => {
  it('keeps the operation across reloads and separates method, attempt and account', () => {
    const first = getCheckoutOperation('a', booking.id, 'BANK_TRANSFER', null, null)
    expect(readCheckoutOperation('a', booking.id)?.idempotencyKey).toBe(first.idempotencyKey)
    expect(getCheckoutOperation('a', booking.id, 'BANK_TRANSFER', null, null).idempotencyKey).toBe(
      first.idempotencyKey,
    )
    expect(
      getCheckoutOperation('a', booking.id, 'BANK_TRANSFER', 'failed-attempt', first)
        .idempotencyKey,
    ).not.toBe(first.idempotencyKey)
    expect(
      getCheckoutOperation('a', booking.id, 'NAPAS_BANK_TRANSFER', null, first).idempotencyKey,
    ).not.toBe(first.idempotencyKey)
    expect(
      getCheckoutOperation('b', booking.id, 'BANK_TRANSFER', null, null).idempotencyKey,
    ).not.toBe(first.idempotencyKey)
    expect(JSON.stringify(sessionStorage)).not.toContain('signature')
  })

  it('ignores corrupt storage and reuses memory when storage is blocked', () => {
    sessionStorage.setItem(`sports-booking.checkout:a:${booking.id}`, '{broken-json')
    expect(readCheckoutOperation('a', booking.id)).toBeNull()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const operation = getCheckoutOperation('a', booking.id, '', null, null)
    expect(getCheckoutOperation('a', booking.id, '', null, operation)).toBe(operation)
  })
})

describe('SePay native form submission', () => {
  it('posts raw ordered fields without letting named inputs shadow native form methods', () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (
      this: HTMLFormElement,
    ) {
      expect(this.isConnected).toBe(true)
    })
    const fields = [...checkout.checkout.fields, { name: 'submit', value: 'must remain a field' }]
    const form = submitSePayForm({ ...checkout.checkout, fields })
    expect(form.getAttribute('action')).toBe(checkout.checkout.action)
    expect(form.getAttribute('method')).toBe('POST')
    expect(form.getAttribute('target')).toBe('_self')
    expect([...new FormData(form)]).toEqual(fields.map((field) => [field.name, field.value]))
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it.each([
    { ...checkout.checkout, method: 'GET' },
    { ...checkout.checkout, action: 'javascript:alert(1)' },
    { ...checkout.checkout, action: 'https://pay.sepay.vn.evil.test/v1/checkout/init' },
    { ...checkout.checkout, action: 'https://pay.sepay.vn/v1/checkout/init?unexpected=1' },
    { ...checkout.checkout, fields: [] },
  ])('rejects an invalid form before attaching or submitting it', (value) => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {})
    expect(() => submitSePayForm(value)).toThrow(
      expect.objectContaining({ code: 'INVALID_CHECKOUT_FORM' }),
    )
    expect(document.querySelector('form[data-sepay-checkout]')).toBeNull()
    expect(submit).not.toHaveBeenCalled()
  })

  it('accepts production and removes the temporary form if native submission fails', () => {
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {
      throw new Error('navigation failed')
    })
    expect(() =>
      submitSePayForm({ ...checkout.checkout, action: 'https://pay.sepay.vn/v1/checkout/init' }),
    ).toThrow('navigation failed')
    expect(document.querySelector('form[data-sepay-checkout]')).toBeNull()
  })
})
