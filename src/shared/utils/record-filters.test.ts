import { describe, expect, it } from 'vitest'
import { filterProblem, paymentDateRange, readUuid, recordReturnPath } from './record-filters'
import { readBookingDate } from '@/features/bookings/presentation'

describe('record filters', () => {
  it('includes the complete last Vietnam day without shifting by browser timezone', () => {
    expect(paymentDateRange('2026-11-05', '2026-11-05')).toEqual({
      from: '2026-11-04T17:00:00.000Z',
      to: '2026-11-05T17:00:00.000Z',
    })
    expect(paymentDateRange('2024-02-29', '2024-12-31')).toEqual({
      from: '2024-02-28T17:00:00.000Z',
      to: '2024-12-31T17:00:00.000Z',
    })
    expect(paymentDateRange(null, '2026-02-30')).toEqual({ from: undefined, to: undefined })
  })
  it('rejects malformed and duplicate URL filters instead of broadening a request', () => {
    const validators = { bookingId: readUuid, from: readBookingDate }
    expect(filterProblem(new URLSearchParams('bookingId=bad'), validators)).toBeTruthy()
    expect(filterProblem(new URLSearchParams('from=2026-02-30'), validators)).toBeTruthy()
    expect(filterProblem(new URLSearchParams('bookingId=&bookingId='), validators)).toBeTruthy()
    expect(
      filterProblem(
        new URLSearchParams('bookingId=AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA&from=2026-11-05'),
        validators,
      ),
    ).toBeNull()
    expect(readUuid('AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA')).toBe(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    )
  })
  it('only accepts a local list return URL and keeps its filters', () => {
    expect(
      recordReturnPath({ from: '/management/payments?status=PENDING&page=2' }, '/payments'),
    ).toBe('/management/payments?status=PENDING&page=2')
    for (const from of [
      'https://evil.example',
      '//evil.example/payments',
      '/payments/other',
      '/login',
      '/payments#bad',
    ]) {
      expect(recordReturnPath({ from }, '/payments')).toBe('/payments')
    }
    expect(recordReturnPath(null, '/payments')).toBe('/payments')
  })
})
