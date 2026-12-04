import { act, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { session } from '@/shared/auth/session'
import type { TokenResponse } from '@/shared/auth/types'
import { paymentKeys } from '@/features/payments/keys'
import { bookingsApi } from './api'
import { bookingKeys } from './keys'
import * as pendingModule from './pending-bookings'
import { PendingBookingReminder } from './components/pending-booking-reminder'
import type { Booking } from './types'

const tokens: TokenResponse = {
  accessToken: 'access',
  refreshToken: 'refresh',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'test@example.com',
    fullName: 'Customer',
    phone: null,
    status: 'ACTIVE',
    roles: ['CUSTOMER'],
    permissions: [],
  },
}
function booking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'booking-a',
    bookingCode: 'BK-A',
    customerId: tokens.user.id,
    status: 'HELD',
    totalAmount: 100000,
    currency: 'VND',
    holdExpiresAt: new Date(Date.now() + 60_000).toISOString(),
    createdAt: new Date().toISOString(),
    confirmedAt: null,
    cancelledBy: null,
    cancelledAt: null,
    cancellationReason: null,
    completedAt: null,
    version: 0,
    slots: [],
    ...overrides,
  }
}
let client: QueryClient
beforeEach(() => {
  session.clear()
  session.apply(tokens)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(() => {
  act(() => {
    client.clear()
    session.clear()
  })
  vi.restoreAllMocks()
})
function renderReminder(path = '/') {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <PendingBookingReminder />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
describe('pending booking reminders', () => {
  it('prioritizes the earliest live hold, respects ownership and uses the latest version', () => {
    const now = Date.now()
    const a = booking({ holdExpiresAt: new Date(now + 100000).toISOString() })
    const b = booking({
      id: 'booking-b',
      holdExpiresAt: new Date(now + 20000).toISOString(),
      status: 'PENDING_PAYMENT',
    })
    const cancelled = booking({ id: 'cancelled', status: 'HELD' })
    expect(
      pendingModule
        .pendingBookingsForUser(
          [
            a,
            b,
            cancelled,
            { ...cancelled, status: 'CANCELLED', version: 1 },
            booking({ id: 'expired', holdExpiresAt: new Date(now).toISOString() }),
            booking({ id: 'other', customerId: 'other-user' }),
            booking({ id: 'invalid', holdExpiresAt: 'invalid' }),
          ],
          tokens.user.id,
          now,
        )
        .map((item) => item.id),
    ).toEqual(['booking-b', 'booking-a'])
  })
  it('checks later pages for both pending statuses and forwards cancellation', async () => {
    const controller = new AbortController()
    const mine = vi.spyOn(bookingsApi, 'mine').mockImplementation(async (filters) => ({
      items: [booking({ id: filters?.status + '-' + filters?.page })],
      pagination: {
        page: filters?.page || 0,
        size: 100,
        totalElements: 101,
        totalPages: 2,
        hasPrevious: Boolean(filters?.page),
        hasNext: !filters?.page,
      },
    }))
    expect(await pendingModule.readPendingBookings(controller.signal)).toHaveLength(4)
    expect(
      mine.mock.calls.map(([filters]) => `${filters?.status}:${filters?.page}`).sort(),
    ).toEqual(['HELD:0', 'HELD:1', 'PENDING_PAYMENT:0', 'PENDING_PAYMENT:1'])
    expect(mine.mock.calls.every(([, signal]) => signal === controller.signal)).toBe(true)
  })
  it('immediately hides a paid booking when a checkout read updates the payment cache', async () => {
    const current = booking()
    vi.spyOn(pendingModule, 'readPendingBookings').mockResolvedValue([current])
    renderReminder()
    await screen.findByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' })
    expect(screen.getByRole('link', { name: 'Tiếp tục' })).toHaveAttribute(
      'href',
      '/bookings/booking-a',
    )
    act(() =>
      client.setQueryData(paymentKeys.forBooking(tokens.user.id, current.id), [
        { status: 'SUCCEEDED' },
      ]),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' }),
      ).not.toBeInTheDocument(),
    )
  })
  it('does not resurrect a cancelled booking from an older pending-list snapshot', async () => {
    const current = booking()
    vi.spyOn(pendingModule, 'readPendingBookings').mockResolvedValue([current])
    client.setQueryData(bookingKeys.detail(tokens.user.id, current.id), {
      ...current,
      status: 'CANCELLED',
      version: 1,
    })
    renderReminder()
    await waitFor(() =>
      expect(client.getQueryData([...bookingKeys.all(tokens.user.id), 'pending-reminder'])).toEqual(
        [current],
      ),
    )
    expect(
      screen.queryByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' }),
    ).not.toBeInTheDocument()
  })
  it.each([['PROVIDER'], ['ADMIN', 'CUSTOMER']])(
    'does not read pending customer bookings for roles %j',
    async (...roles) => {
      session.apply({ ...tokens, user: { ...tokens.user, roles: roles as string[] } })
      const read = vi.spyOn(pendingModule, 'readPendingBookings')
      renderReminder()
      expect(read).not.toHaveBeenCalled()
      expect(
        screen.queryByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' }),
      ).not.toBeInTheDocument()
    },
  )
  it('stays hidden on the active booking screen and disappears on logout', async () => {
    const read = vi.spyOn(pendingModule, 'readPendingBookings').mockResolvedValue([booking()])
    const active = renderReminder('/bookings/booking-a')
    expect(read).not.toHaveBeenCalled()
    active.unmount()
    renderReminder('/notifications')
    await screen.findByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' })
    act(() => session.clear())
    await waitFor(() =>
      expect(
        screen.queryByRole('complementary', { name: 'Nhắc tiếp tục đặt sân' }),
      ).not.toBeInTheDocument(),
    )
  })
})
