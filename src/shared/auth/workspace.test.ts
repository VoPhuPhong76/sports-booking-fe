import { describe, expect, it } from 'vitest'
import { adminDestination, isAdminPath, loginDestination } from './workspace'
import { recordReturnPath } from '@/shared/utils/record-filters'
import type { User } from './types'

const admin: User = {
  id: 'admin',
  email: 'admin@example.com',
  fullName: 'Admin',
  phone: null,
  status: 'ACTIVE',
  roles: ['ADMIN', 'CUSTOMER', 'PROVIDER'],
  permissions: [],
}

describe('admin workspace navigation', () => {
  it.each([
    '/account',
    '/bookings?date=2026-11-30',
    '/management/bookings',
    '//evil.example/admin',
    '/admin/../courts',
    '/admin/login',
  ])('keeps ADMIN login in its dashboard instead of %s', (from) => {
    expect(loginDestination(admin, from)).toBe('/admin')
  })
  it('preserves an admin deep link including filters', () => {
    expect(loginDestination(admin, '/admin/bookings?status=HELD')).toBe(
      '/admin/bookings?status=HELD',
    )
  })
  it('preserves customer login return paths', () => {
    expect(loginDestination({ ...admin, roles: ['CUSTOMER'] }, '/courts/court?slots=0800')).toBe(
      '/courts/court?slots=0800',
    )
  })
  it.each([
    ['/management/bookings', '?status=HELD', '/admin/bookings?status=HELD'],
    ['/bookings/booking-id', '', '/admin/bookings/booking-id'],
    ['/payments/payment-id', '', '/admin/payments/payment-id'],
    ['/payments/result', '?paymentId=payment-id', '/admin/payments/payment-id'],
    ['/account/security', '', '/admin/account/security'],
    ['/courts/court-id', '', '/admin'],
  ])('maps legacy %s into the admin workspace', (path, search, expected) => {
    expect(adminDestination(path, search)).toBe(expected)
  })
  it('keeps record return links within the current workspace', () => {
    expect(
      recordReturnPath({ from: '/management/payments?status=PENDING' }, '/admin/bookings'),
    ).toBe('/admin/payments?status=PENDING')
    expect(recordReturnPath({ from: '/admin/payments' }, '/bookings')).toBe('/bookings')
    expect(recordReturnPath({ from: '//evil.example' }, '/admin/bookings')).toBe('/admin/bookings')
  })
  it.each(['/administrator', '//example.com/admin', '/admin/../../account', '/admin\\..\\account'])(
    'rejects non-workspace return path %s',
    (path) => {
      expect(isAdminPath(path)).toBe(false)
    },
  )
})
