import type { PageResponse } from '@/shared/api/types'

export type BookingStatus =
  'HELD' | 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED' | 'COMPLETED'

export type BookingSlotStatus = BookingStatus

export interface BookingSlot {
  id: string
  courtId: string
  startAt: string
  endAt: string
  priceAmount: number
  currency: string
  status: BookingSlotStatus
  version: number
}

export interface Booking {
  id: string
  bookingCode: string
  customerId: string
  totalAmount: number
  currency: string
  status: BookingStatus
  holdExpiresAt: string
  confirmedAt: string | null
  cancelledBy: string | null
  cancelledAt: string | null
  cancellationReason: string | null
  completedAt: string | null
  version: number
  createdAt: string
  slots: BookingSlot[]
}

export interface CreateBookingHoldRequest {
  courtId: string
  slots: {
    date: string
    startTime: string
    endTime: string
  }[]
}

export interface CancelBookingRequest {
  version: number
  reason: string
}

export interface MyBookingFilters {
  status?: BookingStatus
  date?: string
  page?: number
  size?: number
}

export interface BookingFilters extends MyBookingFilters {
  customerId?: string
  courtId?: string
}

export type BookingPage = PageResponse<Booking>

export interface CreateBookingVariables {
  request: CreateBookingHoldRequest
  // Keep this key and request unchanged when retrying an uncertain result.
  idempotencyKey: string
}

export interface CancelBookingVariables {
  bookingId: string
  request: CancelBookingRequest
}
