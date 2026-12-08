import type { DayOfWeek } from './api'

export const COURT_LIMITS = {
  maxNameLength: 150,
  maxAddressLength: 255,
  maxCityLength: 100,
  maxWardLength: 100,
  maxAmenities: 30,
  maxAmenityLength: 100,
  maxRulesLength: 5000,
  maxClosureReasonLength: 255,
  maxPriceRules: 100,
  minSlotMinutes: 15,
  maxSlotMinutes: 240,
} as const

export const COMMON_AMENITIES = [
  'Bãi giữ xe',
  'Wifi',
  'Nước uống',
  'Phòng thay đồ',
  'Nhà vệ sinh',
  'Cho thuê vợt / bóng',
  'Mái che',
  'Đèn chiếu sáng',
] as const

export const courtStatusBadgeMap = {
  ACTIVE: { label: 'Đã công bố', variant: 'success' as const },
  DRAFT: { label: 'Bản nháp', variant: 'warning' as const },
  INACTIVE: { label: 'Ngừng hoạt động', variant: 'neutral' as const },
}

export const DAY_OF_WEEK_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'Thứ 2',
  TUESDAY: 'Thứ 3',
  WEDNESDAY: 'Thứ 4',
  THURSDAY: 'Thứ 5',
  FRIDAY: 'Thứ 6',
  SATURDAY: 'Thứ 7',
  SUNDAY: 'Chủ nhật',
}

export const DAY_OF_WEEK_OPTIONS: { value: DayOfWeek; label: string }[] = [
  { value: 'MONDAY', label: 'Thứ 2' },
  { value: 'TUESDAY', label: 'Thứ 3' },
  { value: 'WEDNESDAY', label: 'Thứ 4' },
  { value: 'THURSDAY', label: 'Thứ 5' },
  { value: 'FRIDAY', label: 'Thứ 6' },
  { value: 'SATURDAY', label: 'Thứ 7' },
  { value: 'SUNDAY', label: 'Chủ nhật' },
]

export function toTimeInput(value: string): string {
  const match = /^(\d{2}:\d{2})/.exec(value.trim())
  return match ? match[1] : ''
}

export function isValidWholeMinuteTime(value: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) return false
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59
}

export function timeToMinutes(value: string): number {
  const [hours, minutes] = value.slice(0, 5).split(':').map(Number)
  return hours * 60 + minutes
}

export function validateCourtFields(values: {
  sportId: string
  name: string
  address: string
  city: string
  ward: string
  description: string
  amenities: string[]
  rules: string
}):
  | {
      ok: true
      normalized: {
        sportId: string
        name: string
        address: string
        city: string
        ward: string | null
        description: string | null
        amenities: string[]
        rules: string | null
      }
    }
  | { ok: false; error: string } {
  const trimmedName = values.name.trim()
  const trimmedAddress = values.address.trim()
  const trimmedCity = values.city.trim()
  const trimmedWard = values.ward.trim()
  const trimmedDescription = values.description.trim()
  const trimmedRules = values.rules.trim()

  if (!values.sportId || !trimmedName || !trimmedAddress || !trimmedCity) {
    return {
      ok: false,
      error: 'Vui lòng điền đầy đủ môn thể thao, tên sân, địa chỉ và thành phố.',
    }
  }
  if (trimmedName.length > COURT_LIMITS.maxNameLength) {
    return {
      ok: false,
      error: `Tên sân không được vượt quá ${COURT_LIMITS.maxNameLength} ký tự.`,
    }
  }
  if (trimmedAddress.length > COURT_LIMITS.maxAddressLength) {
    return {
      ok: false,
      error: `Địa chỉ không được vượt quá ${COURT_LIMITS.maxAddressLength} ký tự.`,
    }
  }
  if (trimmedCity.length > COURT_LIMITS.maxCityLength) {
    return {
      ok: false,
      error: `Thành phố không được vượt quá ${COURT_LIMITS.maxCityLength} ký tự.`,
    }
  }
  if (trimmedWard.length > COURT_LIMITS.maxWardLength) {
    return {
      ok: false,
      error: `Phường / Xã không được vượt quá ${COURT_LIMITS.maxWardLength} ký tự.`,
    }
  }
  if (trimmedRules.length > COURT_LIMITS.maxRulesLength) {
    return {
      ok: false,
      error: `Nội quy sân không được vượt quá ${COURT_LIMITS.maxRulesLength} ký tự.`,
    }
  }
  if (values.amenities.length > COURT_LIMITS.maxAmenities) {
    return {
      ok: false,
      error: `Mỗi sân có tối đa ${COURT_LIMITS.maxAmenities} tiện ích.`,
    }
  }

  return {
    ok: true,
    normalized: {
      sportId: values.sportId,
      name: trimmedName,
      address: trimmedAddress,
      city: trimmedCity,
      ward: trimmedWard || null,
      description: trimmedDescription || null,
      amenities: values.amenities,
      rules: trimmedRules || null,
    },
  }
}
