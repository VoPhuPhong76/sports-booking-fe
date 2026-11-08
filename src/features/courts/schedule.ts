import type { CourtScheduleSlot } from './types'

export const MAX_BOOKING_SLOTS = 20

// Match the backend's default BOOKING_ZONE_ID, regardless of the browser's timezone.
export function bookingDate(now: number = Date.now()): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: string) => parts.find((item) => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function scheduleDate(value: string | null, today: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < today) return today
  const timestamp = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
    ? value
    : today
}

export function slotKey(slot: Pick<CourtScheduleSlot, 'startTime' | 'endTime'>): string {
  return slot.startTime + '-' + slot.endTime
}

export function slotUnavailableReason(
  slot: CourtScheduleSlot,
  date: string,
  now: number,
): string | null {
  if (slot.closed) return 'Đóng cửa'
  if (!slot.priceConfigured || slot.totalPrice === null) return 'Chưa có giá'
  const start = Date.parse(`${date}T${slot.startTime}+07:00`)
  if (!Number.isFinite(start) || start <= now) return 'Đã qua giờ bắt đầu'
  return null
}
