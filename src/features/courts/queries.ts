import { useQuery } from '@tanstack/react-query'
import { courtsApi } from './api'
import type { CourtFilters } from './types'

export function useSports() {
  return useQuery({ queryKey: ['sports'], queryFn: ({ signal }) => courtsApi.sports(signal) })
}
export function useCourts(filters: CourtFilters) {
  return useQuery({
    queryKey: ['courts', filters],
    queryFn: ({ signal }) => courtsApi.list(filters, signal),
  })
}
export function useCourt(id: string) {
  return useQuery({
    queryKey: ['court', id],
    queryFn: ({ signal }) => courtsApi.detail(id, signal),
    enabled: Boolean(id),
  })
}
