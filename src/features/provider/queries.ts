import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { courtsApi } from '@/features/courts/api'
import { reviewsApi } from '@/features/reviews/api'
import { ApiError } from '@/shared/api/errors'
import { requireCurrentUser, withCurrentUser } from '@/shared/auth/require-user'
import { session } from '@/shared/auth/session'
import { useAuth } from '@/shared/auth/use-auth'
import {
  providerApi,
  type CreateCourtClosureRequest,
  type CreateCourtRequest,
  type UpdateCourtRequest,
  type UpdateOperatingHoursRequest,
  type UpdatePriceRulesRequest,
} from './api'

export function useOwnedCourts(page = 0, enabled = true) {
  const auth = useAuth()
  return useQuery<Awaited<ReturnType<typeof courtsApi.owned>>>({
    queryKey: ['provider-courts', auth.user?.id, page],
    placeholderData: (data, query) => (query?.queryKey[1] === auth.user?.id ? data : undefined),
    queryFn: ({ signal }) => withCurrentUser(auth.user?.id, () => courtsApi.owned(page, signal)),
    enabled:
      enabled && auth.status === 'authenticated' && Boolean(auth.user?.roles.includes('PROVIDER')),
  })
}

export function useOwnedCourt(id: string) {
  const auth = useAuth()
  return useQuery({
    queryKey: ['provider-court', auth.user?.id, id],
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => courtsApi.ownedDetail(id, signal)),
    enabled:
      Boolean(id) &&
      auth.status === 'authenticated' &&
      Boolean(auth.user?.roles.includes('PROVIDER')),
  })
}

export function useCreateCourt() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (request: CreateCourtRequest) =>
      withCurrentUser(user?.id, () => providerApi.createCourt(request, user?.id)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (_court, _variables, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      await client.invalidateQueries({ queryKey: ['provider-courts'] })
    },
  })
}

export function useUpdateCourt(courtId: string) {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (request: UpdateCourtRequest) =>
      withCurrentUser(user?.id, () => providerApi.updateCourt(courtId, request, user?.id)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (updated, _variables, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      client.setQueryData(['provider-court', context.userId, courtId], updated)
      await Promise.all([
        client.invalidateQueries({ queryKey: ['provider-courts'] }),
        client.invalidateQueries({ queryKey: ['courts'] }),
        client.invalidateQueries({ queryKey: ['court', courtId] }),
        client.invalidateQueries({ queryKey: ['court-cities'] }),
      ])
    },
    onError: async (error, _variables, context) => {
      if (
        context &&
        session.getSnapshot().user?.id === context.userId &&
        error instanceof ApiError &&
        error.code === 'OPTIMISTIC_LOCK_CONFLICT'
      ) {
        await Promise.all([
          client.invalidateQueries({ queryKey: ['provider-court', context.userId, courtId] }),
          client.invalidateQueries({ queryKey: ['provider-courts'] }),
        ])
      }
    },
  })
}

export function usePublishCourt() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (courtId: string) =>
      withCurrentUser(user?.id, () => providerApi.publishCourt(courtId, user?.id)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (published, courtId, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      client.setQueryData(['provider-court', context.userId, courtId], published)
      await Promise.all([
        client.invalidateQueries({ queryKey: ['provider-courts'] }),
        client.invalidateQueries({ queryKey: ['courts'] }),
        client.invalidateQueries({ queryKey: ['court', courtId] }),
        client.invalidateQueries({ queryKey: ['court-cities'] }),
        client.invalidateQueries({ queryKey: ['court-availability', courtId] }),
        client.invalidateQueries({ queryKey: ['court-schedule', courtId] }),
      ])
    },
  })
}

export function useCourtOperatingHours(courtId: string) {
  const auth = useAuth()
  return useQuery({
    queryKey: ['provider-court-operating-hours', auth.user?.id, courtId],
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => providerApi.getOperatingHours(courtId, signal)),
    enabled:
      Boolean(courtId) &&
      auth.status === 'authenticated' &&
      Boolean(auth.user?.roles.includes('PROVIDER')),
  })
}

export function useUpdateCourtOperatingHours(courtId: string) {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (request: UpdateOperatingHoursRequest) =>
      withCurrentUser(user?.id, () => providerApi.updateOperatingHours(courtId, request, user?.id)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (updated, _variables, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      client.setQueryData(['provider-court-operating-hours', context.userId, courtId], updated)
      await Promise.all([
        client.invalidateQueries({ queryKey: ['court-availability', courtId] }),
        client.invalidateQueries({ queryKey: ['court-schedule', courtId] }),
      ])
    },
  })
}

export function useCourtPriceRules(courtId: string) {
  const auth = useAuth()
  return useQuery({
    queryKey: ['provider-court-price-rules', auth.user?.id, courtId],
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => providerApi.getPriceRules(courtId, signal)),
    enabled:
      Boolean(courtId) &&
      auth.status === 'authenticated' &&
      Boolean(auth.user?.roles.includes('PROVIDER')),
  })
}

export function useUpdateCourtPriceRules(courtId: string) {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (request: UpdatePriceRulesRequest) =>
      withCurrentUser(user?.id, () => providerApi.updatePriceRules(courtId, request, user?.id)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (updated, _variables, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      client.setQueryData(['provider-court-price-rules', context.userId, courtId], updated)
      await Promise.all([
        client.invalidateQueries({ queryKey: ['court-availability', courtId] }),
        client.invalidateQueries({ queryKey: ['court-schedule', courtId] }),
        client.invalidateQueries({ queryKey: ['courts'] }),
      ])
    },
  })
}

export function useCourtClosures(courtId: string, date: string) {
  const auth = useAuth()
  return useQuery({
    queryKey: ['provider-court-closures', auth.user?.id, courtId, date],
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => providerApi.getClosures(courtId, date, signal)),
    enabled:
      Boolean(courtId && date) &&
      auth.status === 'authenticated' &&
      Boolean(auth.user?.roles.includes('PROVIDER')),
  })
}

export function useCreateCourtClosure(courtId: string) {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (request: CreateCourtClosureRequest) =>
      withCurrentUser(user?.id, () => providerApi.createClosure(courtId, request, user?.id)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (_created, variables, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      await Promise.all([
        client.invalidateQueries({
          queryKey: ['provider-court-closures', context.userId, courtId, variables.closureDate],
        }),
        client.invalidateQueries({ queryKey: ['court-availability', courtId] }),
        client.invalidateQueries({ queryKey: ['court-schedule', courtId] }),
      ])
    },
  })
}

export function useDeleteCourtClosure(courtId: string, date: string) {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (closureId: string) =>
      withCurrentUser(user?.id, () => providerApi.deleteClosure(courtId, closureId, user?.id)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSuccess: async (_data, _closureId, context) => {
      if (session.getSnapshot().user?.id !== context.userId) return
      await Promise.all([
        client.invalidateQueries({
          queryKey: ['provider-court-closures', context.userId, courtId, date],
        }),
        client.invalidateQueries({ queryKey: ['court-availability', courtId] }),
        client.invalidateQueries({ queryKey: ['court-schedule', courtId] }),
      ])
    },
  })
}

export function useCourtReviews(courtId: string, page = 0) {
  return useQuery({
    queryKey: ['court-reviews', courtId, page],
    queryFn: ({ signal }) => reviewsApi.list(courtId, page, signal),
    enabled: Boolean(courtId),
  })
}

export function useReplyCourtReview(courtId: string) {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, version, text }: { id: string; version: number; text: string }) =>
      withCurrentUser(user?.id, () => reviewsApi.reply(id, version, text)),
    onMutate: () => ({ userId: requireCurrentUser(user?.id) }),
    retry: false,
    onSettled: async (_data, _error, _variables, context) => {
      if (context && session.getSnapshot().user?.id === context.userId) {
        await client.invalidateQueries({ queryKey: ['court-reviews', courtId] })
      }
    },
  })
}
