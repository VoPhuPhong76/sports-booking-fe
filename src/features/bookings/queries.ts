import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { paymentKeys } from '@/features/payments/keys'
import { requireCurrentUser, withCurrentUser } from '@/shared/auth/require-user'
import { session } from '@/shared/auth/session'
import { useAuth } from '@/shared/auth/use-auth'
import { bookingsApi } from './api'
import { bookingKeys } from './keys'
import type {
  BookingFilters,
  CancelBookingVariables,
  CreateBookingVariables,
  MyBookingFilters,
} from './types'

export function useMyBookings(filters: MyBookingFilters = {}, enabled = true) {
  const auth = useAuth()
  return useQuery<Awaited<ReturnType<typeof bookingsApi.mine>>>({
    queryKey: bookingKeys.mine(auth.user?.id, filters),
    placeholderData: (data, query) => (query?.queryKey[1] === auth.user?.id ? data : undefined),
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => bookingsApi.mine(filters, signal)),
    enabled:
      enabled && auth.status === 'authenticated' && Boolean(auth.user?.roles.includes('CUSTOMER')),
    staleTime: 0,
  })
}

export function useBookings(filters: BookingFilters = {}, enabled = true) {
  const auth = useAuth()
  return useQuery<Awaited<ReturnType<typeof bookingsApi.list>>>({
    queryKey: bookingKeys.list(auth.user?.id, filters),
    placeholderData: (data, query) => (query?.queryKey[1] === auth.user?.id ? data : undefined),
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => bookingsApi.list(filters, signal)),
    enabled:
      enabled &&
      auth.status === 'authenticated' &&
      Boolean(auth.user?.roles.some((role) => role === 'PROVIDER' || role === 'ADMIN')),
    staleTime: 0,
  })
}

export function useBooking(id: string) {
  const auth = useAuth()
  return useQuery({
    queryKey: bookingKeys.detail(auth.user?.id, id),
    queryFn: ({ signal }) => withCurrentUser(auth.user?.id, () => bookingsApi.detail(id, signal)),
    enabled: auth.status === 'authenticated' && Boolean(id),
    staleTime: 0,
  })
}

export function useCreateBooking() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ request, idempotencyKey }: CreateBookingVariables) =>
      withCurrentUser(user?.id, () => bookingsApi.create(request, idempotencyKey)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (_booking, variables, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      await Promise.all([
        client.invalidateQueries({ queryKey: bookingKeys.all(context.userId) }),
        client.invalidateQueries({ queryKey: ['court-availability', variables.request.courtId] }),
      ])
    },
  })
}

export function useCancelBooking() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ bookingId, request }: CancelBookingVariables) =>
      withCurrentUser(user?.id, () => bookingsApi.cancel(bookingId, request)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (booking, _variables, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      const detailKey = bookingKeys.detail(context.userId, booking.id)
      await client.cancelQueries({ queryKey: detailKey })
      if (session.getSnapshot().user?.id !== context.userId) return
      client.setQueryData(detailKey, booking)
      await Promise.all([
        client.invalidateQueries({ queryKey: bookingKeys.all(context.userId) }),
        client.invalidateQueries({ queryKey: paymentKeys.all(context.userId) }),
        ...[...new Set(booking.slots.map((slot) => slot.courtId))].map((courtId) =>
          client.invalidateQueries({ queryKey: ['court-availability', courtId] }),
        ),
      ])
    },
  })
}

export function useCompleteBooking() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => withCurrentUser(user?.id, () => bookingsApi.complete(id)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (booking, _id, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      const key = bookingKeys.detail(context.userId, booking.id)
      await client.cancelQueries({ queryKey: key })
      if (session.getSnapshot().user?.id !== context.userId) return
      client.setQueryData(key, booking)
      await Promise.all([
        client.invalidateQueries({ queryKey: bookingKeys.all(context.userId) }),
        client.invalidateQueries({ queryKey: ['booking-review', context.userId, booking.id] }),
      ])
    },
  })
}
