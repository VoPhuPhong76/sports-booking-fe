import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { withCurrentUser } from '@/shared/auth/require-user'
import { session } from '@/shared/auth/session'
import { notificationsApi } from './api'

export const notificationKeys = {
  all: (userId?: string) => ['notifications', userId] as const,
  list: (userId: string | undefined, page: number) =>
    ['notifications', userId, 'list', page] as const,
  unread: (userId?: string) => ['notifications', userId, 'unread'] as const,
}
export function useNotifications(page: number, enabled = true) {
  const { user, status } = useAuth()
  return useQuery({
    queryKey: notificationKeys.list(user?.id, page),
    queryFn: ({ signal }) => withCurrentUser(user?.id, () => notificationsApi.list(page, signal)),
    enabled: enabled && status === 'authenticated',
    staleTime: 0,
    refetchInterval: 30_000,
  })
}
export function useUnreadNotifications() {
  const { user, status } = useAuth()
  return useQuery({
    queryKey: notificationKeys.unread(user?.id),
    queryFn: ({ signal }) => withCurrentUser(user?.id, () => notificationsApi.unread(signal)),
    enabled: status === 'authenticated',
    staleTime: 0,
    refetchInterval: 30_000,
  })
}
export function useReadNotification() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string | null) =>
      withCurrentUser(user?.id, () =>
        id ? notificationsApi.read(id) : notificationsApi.readAll(),
      ),
    retry: false,
    onSuccess: async () => {
      if (session.getSnapshot().user?.id === user?.id)
        await client.invalidateQueries({ queryKey: notificationKeys.all(user?.id) })
    },
  })
}
