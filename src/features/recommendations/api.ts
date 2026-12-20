import { z } from 'zod'
import { courtSchema } from '@/features/courts/schemas'
import { apiRequest } from '@/shared/api/client'
import { moneySchema, parseResponse } from '@/shared/api/schema'

const itemSchema = z.object({
  court: courtSchema,
  personalized: z.boolean(),
  averageStars: z.number().nullish(),
  reviewCount: z.number().optional(),
  match: z
    .object({
      date: z.string(),
      startTime: z.string(),
      endTime: z.string(),
      totalPrice: moneySchema,
      currency: z.string(),
    })
    .nullable(),
})

const settingsSchema = z.object({
  useBookings: z.boolean(),
  useViews: z.boolean(),
  strategy: z.enum(['PERSONALIZED', 'POPULAR', 'RATING']),
  modelVersion: z.enum(['V1', 'V2']),
})

export type RecommendationSettings = z.infer<typeof settingsSchema>

export async function recommendCourts(params: string, signal: AbortSignal, userId?: string) {
  const path = userId ? '/recommendations/courts/me' : '/recommendations/courts'
  const data = await apiRequest(path + (params ? '?' + params : ''), {
    auth: Boolean(userId),
    expectedUserId: userId,
    signal,
  })
  return parseResponse(z.array(itemSchema), data)
}

export function recordCourtView(courtId: string, userId: string, signal: AbortSignal) {
  return apiRequest<void>('/recommendations/courts/' + encodeURIComponent(courtId) + '/view', {
    method: 'POST',
    expectedUserId: userId,
    signal,
  })
}

export async function getRecommendationSettings(signal: AbortSignal, userId: string) {
  return parseResponse(
    settingsSchema,
    await apiRequest('/admin/recommendations', { signal, expectedUserId: userId }),
  )
}

export async function saveRecommendationSettings(json: RecommendationSettings, userId: string) {
  return parseResponse(
    settingsSchema,
    await apiRequest('/admin/recommendations', { method: 'PUT', json, expectedUserId: userId }),
  )
}
