import { readBookingDate } from '@/features/bookings/presentation'
import { adminDestination, providerDestination } from '@/shared/auth/workspace'

export function readUuid(value: string | null): string | undefined {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    ? value.toLowerCase()
    : undefined
}

export function filterProblem(
  params: URLSearchParams,
  fields: Record<string, (value: string) => unknown>,
): string | null {
  for (const [key, validate] of Object.entries(fields)) {
    const values = params.getAll(key)
    if (values.length > 1 || (values[0] && !validate(values[0])))
      return 'Bộ lọc chưa hợp lệ. Vui lòng kiểm tra trạng thái, ngày và mã định danh UUID.'
  }
  return null
}

// The UI includes both Vietnam calendar days. BE uses [from, to) instants.
export function paymentDateRange(from: string | null, to: string | null) {
  const start = readBookingDate(from)
  const end = readBookingDate(to)
  return {
    from: start ? new Date(start + 'T00:00:00+07:00').toISOString() : undefined,
    to: end ? new Date(Date.parse(end + 'T00:00:00+07:00') + 86_400_000).toISOString() : undefined,
  }
}

export function formFilters(form: HTMLFormElement): URLSearchParams {
  const params = new URLSearchParams()
  new FormData(form).forEach((value, key) => {
    if (typeof value === 'string' && value.trim()) params.set(key, value.trim())
  })
  return params
}

export function recordReturnPath(state: unknown, fallback: string): string {
  if (!state || typeof state !== 'object' || !('from' in state) || typeof state.from !== 'string')
    return fallback
  const admin = fallback.startsWith('/admin/')
  const provider = !admin && (fallback === '/provider' || fallback.startsWith('/provider/'))
  let from = state.from
  const [pathname, search] = from.split('?')
  const publicLists = ['/bookings', '/payments', '/management/bookings', '/management/payments']
  if (admin && publicLists.includes(pathname))
    from = adminDestination(pathname, search ? '?' + search : '')
  if (provider && (pathname === '/management' || pathname.startsWith('/management/')))
    from = providerDestination(pathname, search ? '?' + search : '')
  const allowed = admin
    ? ['/admin/bookings', '/admin/payments']
    : provider
      ? [
          '/provider',
          '/provider/bookings',
          '/provider/payments',
          '/provider/courts',
          '/provider/schedule',
        ]
      : publicLists
  return allowed.includes(from.split('?')[0]) ? from : fallback
}
