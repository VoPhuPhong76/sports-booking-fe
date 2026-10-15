import { apiRequest } from '@/shared/api/client'
import type { Court, CourtFilters, CourtPage, Sport } from './types'

function queryString(filters: CourtFilters) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value))
  })
  return params.toString()
}

export const courtsApi = {
  sports: (signal?: AbortSignal) => apiRequest<Sport[]>('/sports', { auth: false, signal }),
  list: (filters: CourtFilters, signal?: AbortSignal) =>
    apiRequest<CourtPage>('/courts?' + queryString(filters), { auth: false, signal }),
  detail: (id: string, signal?: AbortSignal) =>
    apiRequest<Court>('/courts/' + encodeURIComponent(id), { auth: false, signal }),
  owned: (page: number, signal?: AbortSignal) =>
    apiRequest<CourtPage>('/provider/courts?page=' + page + '&size=20', { signal }),
}
