import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getHoldOperation } from '@/features/bookings/hold-operation'
import {
  holdTimeRemaining,
  readBookingDate,
  readBookingStatus,
} from '@/features/bookings/presentation'
import { bookingDate, scheduleDate, slotUnavailableReason } from './schedule'
import type { CourtSlotUnavailableReason } from './types'

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})
afterEach(() => vi.restoreAllMocks())

describe('court schedule and booking selection rules', () => {
  it('uses the Vietnam calendar day even before midnight in UTC', () => {
    expect(bookingDate(Date.parse('2026-11-05T18:00:00Z'))).toBe('2026-11-06')
    expect(scheduleDate('2026-02-30', '2026-02-01')).toBe('2026-02-01')
    expect(scheduleDate('2026-11-04', '2026-11-05')).toBe('2026-11-05')
    expect(scheduleDate('2026-11-06', '2026-11-05')).toBe('2026-11-06')
    // History filters may deliberately select a day in the past.
    expect(readBookingDate('2020-01-01')).toBe('2020-01-01')
    expect(readBookingDate('2026-02-30')).toBeUndefined()
    expect(readBookingStatus('UNKNOWN')).toBeUndefined()
  })

  it('disables closed, unpriced and already-started slots between availability refreshes', () => {
    const slot = {
      startTime: '08:00:00',
      endTime: '09:00:00',
      totalPrice: 100000,
      priceConfigured: true,
      closed: false,
      available: true,
      unavailableReason: null,
    }
    expect(slotUnavailableReason(slot, '2026-11-05', Date.parse('2026-11-05T00:59:59Z'))).toBeNull()
    expect(slotUnavailableReason(slot, '2026-11-05', Date.parse('2026-11-05T01:00:00Z'))).toBe(
      'Đã qua giờ bắt đầu',
    )
    expect(slotUnavailableReason({ ...slot, closed: true }, '2026-11-05', 0)).toBe('Đóng cửa')
    expect(
      slotUnavailableReason({ ...slot, totalPrice: null, priceConfigured: false }, '2026-11-05', 0),
    ).toBe('Chưa có giá')
  })

  it.each<[CourtSlotUnavailableReason, string]>([
    ['BOOKED', 'Đã được đặt'],
    ['PENDING_PAYMENT', 'Đang chờ thanh toán'],
    ['HELD', 'Đang được giữ chỗ'],
    ['PAST', 'Đã qua giờ bắt đầu'],
    ['CLOSED', 'Đóng cửa'],
    ['PRICE_NOT_CONFIGURED', 'Chưa có giá'],
  ])('uses the server reason %s before local restrictions', (unavailableReason, message) => {
    expect(
      slotUnavailableReason(
        {
          startTime: '08:00:00',
          endTime: '09:00:00',
          totalPrice: null,
          priceConfigured: false,
          closed: true,
          available: false,
          unavailableReason,
        },
        '2026-11-05',
        Date.parse('2026-11-06T00:00:00Z'),
      ),
    ).toBe(message)
  })

  it('retains an idempotency key across reloads and slot ordering, but separates accounts', async () => {
    const request = {
      courtId: 'court',
      slots: [
        { date: '2026-11-06', startTime: '08:00', endTime: '09:00' },
        { date: '2026-11-06', startTime: '09:00', endTime: '10:00' },
      ],
    }
    const first = await getHoldOperation('customer-a', request, null)
    const restored = await getHoldOperation(
      'customer-a',
      { ...request, slots: [...request.slots].reverse() },
      null,
    )
    expect(restored.idempotencyKey).toBe(first.idempotencyKey)
    expect((await getHoldOperation('customer-b', request, null)).idempotencyKey).not.toBe(
      first.idempotencyKey,
    )
    expect(
      (
        await getHoldOperation(
          'customer-a',
          { ...request, slots: request.slots.slice(0, 1) },
          first,
        )
      ).idempotencyKey,
    ).not.toBe(first.idempotencyKey)
  })

  it('still reuses the operation when browser storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const request = {
      courtId: 'court',
      slots: [{ date: '2026-11-06', startTime: '08:00', endTime: '09:00' }],
    }
    const first = await getHoldOperation('customer-a', request, null)
    expect(await getHoldOperation('customer-a', request, first)).toBe(first)
  })

  it('clamps the hold countdown at zero', () => {
    expect(holdTimeRemaining('2026-11-05T01:10:00Z', Date.parse('2026-11-05T01:00:00Z'))).toBe(
      '10:00',
    )
    expect(holdTimeRemaining('2026-11-05T01:10:00Z', Date.parse('2026-11-05T01:10:01Z'))).toBe(
      '00:00',
    )
  })
})

it('retains A after another selection B on the same court', async () => {
  const request = {
    courtId: 'journal-court',
    slots: [{ date: '2026-11-06', startTime: '08:00', endTime: '09:00' }],
  }
  const a = await getHoldOperation('journal-user', request, null)
  await getHoldOperation(
    'journal-user',
    { ...request, slots: [{ date: '2026-11-06', startTime: '10:00', endTime: '11:00' }] },
    null,
  )
  expect((await getHoldOperation('journal-user', request, null)).idempotencyKey).toBe(
    a.idempotencyKey,
  )
})
