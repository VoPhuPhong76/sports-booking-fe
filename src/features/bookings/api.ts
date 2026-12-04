import { parseResponse } from '@/shared/api/schema'
import { bookingSchema, bookingPageSchema } from './schemas'
import { apiRequest } from '@/shared/api/client'
import type {
  Booking,
  BookingFilters,
  BookingPage,
  CancelBookingRequest,
  CreateBookingHoldRequest,
  MyBookingFilters,
} from './types'

function queryString(filters: BookingFilters) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value))
  })
  const query = params.toString()
  return query ? '?' + query : ''
}

const detailPath = (id: string) => '/bookings/' + encodeURIComponent(id)

export const bookingsApi = {
  create: (request: CreateBookingHoldRequest, idempotencyKey: string) =>
    apiRequest<Booking>('/bookings', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      json: request,
    }).then((data) => parseResponse(bookingSchema, data)),
  mine: (filters: MyBookingFilters = {}, signal?: AbortSignal) =>
    apiRequest<BookingPage>('/bookings/me' + queryString(filters), { signal }).then((data) =>
      parseResponse(bookingPageSchema, data),
    ),
  list: (filters: BookingFilters = {}, signal?: AbortSignal) =>
    apiRequest<BookingPage>('/bookings' + queryString(filters), { signal }).then((data) =>
      parseResponse(bookingPageSchema, data),
    ),
  detail: (id: string, signal?: AbortSignal) =>
    apiRequest<Booking>(detailPath(id), { signal }).then((data) =>
      parseResponse(bookingSchema, data),
    ),
  cancel: (id: string, request: CancelBookingRequest) =>
    apiRequest<Booking>(detailPath(id) + '/cancellations', { method: 'POST', json: request }).then(
      (data) => parseResponse(bookingSchema, data),
    ),
  complete: (id: string) =>
    apiRequest<Booking>(detailPath(id) + '/completion', { method: 'POST' }).then((data) =>
      parseResponse(bookingSchema, data),
    ),
}
