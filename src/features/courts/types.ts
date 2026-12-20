import type { PageResponse } from '@/shared/api/types'

export interface Sport {
  id: string
  code: string
  name: string
  description: string | null
  imageUrl?: string | null
}
export interface ImageVariant {
  url: string
  width: number
  height: number
  sizeBytes: number
  contentType: string
}
export interface CourtImage {
  id: string
  url: string
  cover: boolean
  displayOrder: number
  variants?: Partial<Record<'thumbnail' | 'card' | 'detail', ImageVariant>>
}
export interface Court {
  id: string
  ownerId: string
  sportId: string
  sportName: string
  name: string
  address: string
  city: string
  ward: string | null
  description: string | null
  status: 'DRAFT' | 'ACTIVE' | 'INACTIVE'
  version?: number
  amenities: string[]
  rules: string | null
  images: CourtImage[]
  coverImageUrl: string | null
  location?: CourtLocation | null
  cardDetails?: {
    date: string
    openingTime: string | null
    closingTime: string | null
    minPricePerHour: number | null
    maxPricePerHour: number | null
  } | null
}
export interface CourtFilters {
  keyword?: string
  city?: string
  sportId?: string
  sportCode?: string
  page?: number
  size?: number
}
export type CourtPage = PageResponse<Court>

export interface CourtScheduleSlot {
  startTime: string
  endTime: string
  totalPrice: number | null
  priceConfigured: boolean
  closed: boolean
}

export interface CourtSchedule {
  courtId: string
  date: string
  currency: string
  slots: CourtScheduleSlot[]
}

export type CourtSlotUnavailableReason =
  'BOOKED' | 'PENDING_PAYMENT' | 'HELD' | 'PAST' | 'CLOSED' | 'PRICE_NOT_CONFIGURED'

export interface CourtAvailabilitySlot extends CourtScheduleSlot {
  available: boolean
  unavailableReason: CourtSlotUnavailableReason | null
}

export interface CourtAvailability extends CourtSchedule {
  slots: CourtAvailabilitySlot[]
}
export type CourtLocation = { latitude: number; longitude: number }
