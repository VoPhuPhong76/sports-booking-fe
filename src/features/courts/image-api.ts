import { apiBlob, apiRequest } from '@/shared/api/client'
import { readImage } from '@/shared/uploads/read-image'
import type { CourtImage } from './types'

const base = (courtId: string) => '/provider/courts/' + encodeURIComponent(courtId) + '/images'
export const courtImagesApi = {
  list: (courtId: string, signal?: AbortSignal) =>
    apiRequest<CourtImage[]>(base(courtId), { signal }),
  attach: (courtId: string, uploadId: string) =>
    apiRequest<CourtImage>(base(courtId), { method: 'POST', json: { uploadId } }),
  cover: (courtId: string, imageId: string) =>
    apiRequest<CourtImage>(base(courtId) + '/' + encodeURIComponent(imageId) + '/cover', {
      method: 'PUT',
    }),
  remove: (courtId: string, imageId: string) =>
    apiRequest<void>(base(courtId) + '/' + encodeURIComponent(imageId), { method: 'DELETE' }),
  content: async (courtId: string, imageId: string, signal?: AbortSignal) => {
    const path = base(courtId) + '/' + encodeURIComponent(imageId)
    const access = await apiRequest<{ url?: string | null }>(path + '/access', { signal })
    return access.url ? readImage(access.url, signal) : apiBlob(path + '/content', { signal })
  },
}
