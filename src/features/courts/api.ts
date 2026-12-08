import { z } from 'zod'
import { parseResponse } from '@/shared/api/schema'
import {
  sportsSchema,
  courtSchema,
  courtPageSchema,
  scheduleSchema,
  availabilitySchema,
} from './schemas'
import { apiRequest } from '@/shared/api/client'
import type {
  Court,
  CourtAvailability,
  CourtFilters,
  CourtPage,
  CourtSchedule,
  Sport,
} from './types'

function queryString(filters: CourtFilters) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value))
  })
  return params.toString()
}

export const courtsApi = {
  cities: (signal?: AbortSignal) =>
    apiRequest<string[]>('/courts/cities', { auth: false, signal }).then((data) =>
      parseResponse(z.array(z.string()), data),
    ),
  sports: (signal?: AbortSignal) =>
    apiRequest<Sport[]>('/sports', { auth: false, signal }).then((data) =>
      parseResponse(sportsSchema, data),
    ),
  list: (filters: CourtFilters, signal?: AbortSignal) =>
    apiRequest<CourtPage>('/courts?' + queryString(filters), { auth: false, signal }).then((data) =>
      parseResponse(courtPageSchema, data),
    ),
  detail: (id: string, signal?: AbortSignal) =>
    apiRequest<Court>('/courts/' + encodeURIComponent(id), { auth: false, signal }).then((data) =>
      parseResponse(courtSchema, data),
    ),
  schedule: (id: string, date: string, signal?: AbortSignal) =>
    apiRequest<CourtSchedule>(
      '/courts/' + encodeURIComponent(id) + '/schedule?' + new URLSearchParams({ date }),
      { auth: false, signal },
    ).then((data) => parseResponse(scheduleSchema, data)),
  availability: (id: string, date: string, signal?: AbortSignal) =>
    apiRequest<CourtAvailability>(
      '/courts/' + encodeURIComponent(id) + '/availability?' + new URLSearchParams({ date }),
      { auth: false, signal },
    ).then((data) => parseResponse(availabilitySchema, data)),
  owned: (page: number, signal?: AbortSignal) =>
    apiRequest<CourtPage>('/provider/courts?page=' + page + '&size=20', { signal }).then((data) =>
      parseResponse(courtPageSchema, data),
    ),
  ownedDetail: (id: string, signal?: AbortSignal) =>
    apiRequest<Court>('/provider/courts/' + encodeURIComponent(id), { signal }).then((data) =>
      parseResponse(courtSchema, data),
    ),
}
