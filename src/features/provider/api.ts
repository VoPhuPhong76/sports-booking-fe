import { z } from 'zod'
import { apiRequest } from '@/shared/api/client'
import { idSchema, moneySchema, parseResponse } from '@/shared/api/schema'
import { courtSchema } from '@/features/courts/schemas'
import type { Court } from '@/features/courts/types'

export const DAYS_OF_WEEK = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number]

export const dayOfWeekSchema = z.enum(DAYS_OF_WEEK)

export const operatingHoursSchema = z.object({
  dayOfWeek: dayOfWeekSchema,
  openingTime: z.string(),
  closingTime: z.string(),
  slotDurationMinutes: z.number().int().min(15).max(240),
})

export const priceRuleSchema = z.object({
  dayOfWeek: dayOfWeekSchema,
  startTime: z.string(),
  endTime: z.string(),
  pricePerHour: moneySchema.refine((value) => value > 0, 'Price must be positive'),
})

export const courtClosureSchema = z.object({
  id: idSchema,
  courtId: idSchema,
  closureDate: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  reason: z.string(),
})

export type CourtOperatingHours = z.infer<typeof operatingHoursSchema>
export type CourtPriceRule = z.infer<typeof priceRuleSchema>
export type CourtClosure = z.infer<typeof courtClosureSchema>

export type CreateCourtRequest = {
  sportId: string
  name: string
  address: string
  city: string
  ward?: string | null
  description?: string | null
  amenities?: string[]
  rules?: string | null
}

export type UpdateCourtRequest = {
  location?: { latitude: number | null; longitude: number | null }
  version: number
  sportId: string
  name: string
  address: string
  city: string
  ward: string | null
  description: string | null
  amenities: string[]
  rules: string | null
}

export type UpdateOperatingHoursRequest = {
  days: CourtOperatingHours[]
}

export type UpdatePriceRulesRequest = {
  rules: CourtPriceRule[]
}

export type CreateCourtClosureRequest = {
  closureDate: string
  startTime: string
  endTime: string
  reason: string
}

export const providerApi = {
  createCourt: async (
    request: CreateCourtRequest,
    expectedUserId?: string,
  ): Promise<Court | null> => {
    const data = await apiRequest<unknown>('/courts', {
      method: 'POST',
      expectedUserId,
      json: request,
    })
    const parsed = courtSchema.safeParse(data)
    return parsed.success ? parsed.data : null
  },
  updateCourt: async (
    id: string,
    request: UpdateCourtRequest,
    expectedUserId?: string,
  ): Promise<Court> => {
    const data = await apiRequest<unknown>('/courts/' + encodeURIComponent(id), {
      method: 'PUT',
      expectedUserId,
      json: request,
    })
    return parseResponse(courtSchema, data)
  },
  publishCourt: async (id: string, expectedUserId?: string): Promise<Court> => {
    const data = await apiRequest<unknown>('/courts/' + encodeURIComponent(id) + '/publish', {
      method: 'POST',
      expectedUserId,
    })
    return parseResponse(courtSchema, data)
  },
  getOperatingHours: async (id: string, signal?: AbortSignal): Promise<CourtOperatingHours[]> => {
    const data = await apiRequest<unknown>(
      '/provider/courts/' + encodeURIComponent(id) + '/operating-hours',
      { signal },
    )
    return parseResponse(z.array(operatingHoursSchema), data)
  },
  updateOperatingHours: async (
    id: string,
    request: UpdateOperatingHoursRequest,
    expectedUserId?: string,
  ): Promise<CourtOperatingHours[]> => {
    const data = await apiRequest<unknown>(
      '/provider/courts/' + encodeURIComponent(id) + '/operating-hours',
      {
        method: 'PUT',
        expectedUserId,
        json: request,
      },
    )
    return parseResponse(z.array(operatingHoursSchema), data)
  },
  getPriceRules: async (id: string, signal?: AbortSignal): Promise<CourtPriceRule[]> => {
    const data = await apiRequest<unknown>(
      '/provider/courts/' + encodeURIComponent(id) + '/price-rules',
      { signal },
    )
    return parseResponse(z.array(priceRuleSchema), data)
  },
  updatePriceRules: async (
    id: string,
    request: UpdatePriceRulesRequest,
    expectedUserId?: string,
  ): Promise<CourtPriceRule[]> => {
    const data = await apiRequest<unknown>(
      '/provider/courts/' + encodeURIComponent(id) + '/price-rules',
      {
        method: 'PUT',
        expectedUserId,
        json: request,
      },
    )
    return parseResponse(z.array(priceRuleSchema), data)
  },
  getClosures: async (id: string, date: string, signal?: AbortSignal): Promise<CourtClosure[]> => {
    const data = await apiRequest<unknown>(
      '/provider/courts/' + encodeURIComponent(id) + '/closures?' + new URLSearchParams({ date }),
      { signal },
    )
    return parseResponse(z.array(courtClosureSchema), data)
  },
  createClosure: async (
    id: string,
    request: CreateCourtClosureRequest,
    expectedUserId?: string,
  ): Promise<CourtClosure> => {
    const data = await apiRequest<unknown>(
      '/provider/courts/' + encodeURIComponent(id) + '/closures',
      {
        method: 'POST',
        expectedUserId,
        json: request,
      },
    )
    return parseResponse(courtClosureSchema, data)
  },
  deleteClosure: async (id: string, closureId: string, expectedUserId?: string): Promise<void> => {
    await apiRequest<void>(
      '/provider/courts/' + encodeURIComponent(id) + '/closures/' + encodeURIComponent(closureId),
      {
        method: 'DELETE',
        expectedUserId,
      },
    )
  },
}
