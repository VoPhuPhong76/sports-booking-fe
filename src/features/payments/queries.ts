import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { bookingKeys } from '@/features/bookings/keys'
import { requireCurrentUser, withCurrentUser } from '@/shared/auth/require-user'
import { session } from '@/shared/auth/session'
import { useAuth } from '@/shared/auth/use-auth'
import { paymentsApi } from './api'
import { paymentKeys } from './keys'
import type { CreatePaymentVariables, PaymentFilters } from './types'

export function usePayments(filters: PaymentFilters = {}, enabled = true) {
  const auth = useAuth()
  return useQuery<Awaited<ReturnType<typeof paymentsApi.list>>>({
    queryKey: paymentKeys.list(auth.user?.id, filters),
    placeholderData: (data, query) => (query?.queryKey[1] === auth.user?.id ? data : undefined),
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => paymentsApi.list(filters, signal)),
    enabled:
      enabled &&
      auth.status === 'authenticated' &&
      Boolean(auth.user?.roles.some((role) => ['CUSTOMER', 'PROVIDER', 'ADMIN'].includes(role))),
    staleTime: 0,
  })
}

export function usePayment(id: string) {
  const auth = useAuth()
  return useQuery({
    queryKey: paymentKeys.detail(auth.user?.id, id),
    queryFn: ({ signal }) => withCurrentUser(auth.user?.id, () => paymentsApi.detail(id, signal)),
    enabled: auth.status === 'authenticated' && Boolean(id),
    staleTime: 0,
  })
}

export function useBookingPayments(bookingId: string) {
  const auth = useAuth()
  return useQuery({
    queryKey: paymentKeys.forBooking(auth.user?.id, bookingId),
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => paymentsApi.forBooking(bookingId, signal)),
    enabled: auth.status === 'authenticated' && Boolean(bookingId),
    staleTime: 0,
  })
}

export function useCreatePayment() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ bookingId, idempotencyKey, request }: CreatePaymentVariables) =>
      withCurrentUser(user?.id, () => paymentsApi.create(bookingId, idempotencyKey, request)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (_checkout, _variables, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      await Promise.all([
        client.invalidateQueries({ queryKey: bookingKeys.all(context.userId) }),
        client.invalidateQueries({ queryKey: paymentKeys.all(context.userId) }),
      ])
    },
  })
}

export function useResumeCheckout() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (paymentId: string) =>
      withCurrentUser(user?.id, () => paymentsApi.resumeCheckout(paymentId)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (_checkout, _variables, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      await Promise.all([
        client.invalidateQueries({ queryKey: bookingKeys.all(context.userId) }),
        client.invalidateQueries({ queryKey: paymentKeys.all(context.userId) }),
      ])
    },
  })
}
