import { parseResponse } from '@/shared/api/schema'
import { paymentSchema, paymentPageSchema, checkoutSchema, paymentsSchema } from './schemas'
import { apiRequest } from '@/shared/api/client'
import type {
  CreatePaymentRequest,
  Payment,
  PaymentCheckoutResponse,
  PaymentFilters,
  PaymentPage,
} from './types'

function queryString(filters: PaymentFilters) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value))
  })
  const query = params.toString()
  return query ? '?' + query : ''
}

const bookingPath = (bookingId: string) =>
  '/bookings/' + encodeURIComponent(bookingId) + '/payments'
const detailPath = (id: string) => '/payments/' + encodeURIComponent(id)

export const paymentsApi = {
  create: (bookingId: string, idempotencyKey: string, request: CreatePaymentRequest = {}) =>
    apiRequest<PaymentCheckoutResponse>(bookingPath(bookingId), {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      json: request,
    }).then((data) => parseResponse(checkoutSchema, data)),
  forBooking: (bookingId: string, signal?: AbortSignal) =>
    apiRequest<Payment[]>(bookingPath(bookingId), { signal }).then((data) =>
      parseResponse(paymentsSchema, data),
    ),
  list: (filters: PaymentFilters = {}, signal?: AbortSignal) =>
    apiRequest<PaymentPage>('/payments' + queryString(filters), { signal }).then((data) =>
      parseResponse(paymentPageSchema, data),
    ),
  detail: (id: string, signal?: AbortSignal) =>
    apiRequest<Payment>(detailPath(id), { signal }).then((data) =>
      parseResponse(paymentSchema, data),
    ),
  resumeCheckout: (id: string) =>
    apiRequest<PaymentCheckoutResponse>(detailPath(id) + '/checkout', { method: 'POST' }).then(
      (data) => parseResponse(checkoutSchema, data),
    ),
}
