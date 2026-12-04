import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { session } from '@/shared/auth/session'
import { withCurrentUser } from '@/shared/auth/require-user'
import { bookingKeys } from '@/features/bookings/keys'
import { ApiError } from '@/shared/api/errors'
import { paymentKeys } from './keys'
import { paymentAdminApi, type RefundFilters } from './admin-api'

export const adminPaymentKeys = {
  all: (userId?: string) => ['payment-admin', userId] as const,
  refunds: (userId: string | undefined, filters: RefundFilters) =>
    ['payment-admin', userId, 'refunds', filters] as const,
  refund: (userId: string | undefined, id: string) =>
    ['payment-admin', userId, 'refund', id] as const,
}
export function useRefunds(filters: RefundFilters, enabled = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: adminPaymentKeys.refunds(user?.id, filters),
    queryFn: ({ signal }) =>
      withCurrentUser(user?.id, () => paymentAdminApi.refunds(filters, signal)),
    enabled: enabled && Boolean(user?.roles.includes('ADMIN')),
    staleTime: 0,
  })
}
export function useRefund(id: string) {
  const { user } = useAuth()
  return useQuery({
    queryKey: adminPaymentKeys.refund(user?.id, id),
    queryFn: ({ signal }) => withCurrentUser(user?.id, () => paymentAdminApi.refund(id, signal)),
    enabled: Boolean(id && user?.roles.includes('ADMIN')),
    staleTime: 0,
  })
}
export function useAdminPaymentMutation<T, R>(action: (variables: T) => Promise<R>) {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (variables: T) => {
      if (!user?.roles.includes('ADMIN'))
        throw new ApiError(403, 'ACCESS_DENIED', 'Thao tác dành cho quản trị viên.')
      return withCurrentUser(user.id, () => action(variables))
    },
    retry: false,
    onSettled: async () => {
      if (!user || session.getSnapshot().user?.id !== user.id) return
      await Promise.all([
        client.invalidateQueries({ queryKey: adminPaymentKeys.all(user.id) }),
        client.invalidateQueries({ queryKey: paymentKeys.all(user.id) }),
        client.invalidateQueries({ queryKey: bookingKeys.all(user.id) }),
      ])
    },
  })
}
