import { apiBlob, apiRequest } from '@/shared/api/client'
import { readImage } from '@/shared/uploads/read-image'
import type { CourtImage } from './types'
import { session } from '@/shared/auth/session'
import { requireCurrentUser } from '@/shared/auth/require-user'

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
    const userId = requireCurrentUser(session.getSnapshot().user?.id)
    const path = base(courtId) + '/' + encodeURIComponent(imageId)
    const access = await apiRequest<{ url?: string | null }>(path + '/access', { signal })
    requireCurrentUser(userId)
    return access.url ? readImage(access.url, signal) : apiBlob(path + '/content', { signal })
  },
}
