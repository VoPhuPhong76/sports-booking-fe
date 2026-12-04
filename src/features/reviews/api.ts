import { z } from 'zod'
import { apiRequest } from '@/shared/api/client'
import { idSchema, instantSchema, pageSchema, parseResponse } from '@/shared/api/schema'
export const reviewSchema = z.object({
  id: idSchema,
  courtId: idSchema,
  stars: z.number().int().min(1).max(5),
  comment: z.string(),
  reply: z.string().nullable(),
  createdAt: instantSchema,
  version: z.number().int().nonnegative(),
})
export const managedReviewSchema = z.object({
  review: reviewSchema,
  hidden: z.boolean(),
  reason: z.string().nullable(),
})
export type Review = z.infer<typeof reviewSchema>
const ownPath = (id: string) => '/bookings/' + encodeURIComponent(id) + '/review'
export const reviewsApi = {
  list: (courtId: string, page: number, signal?: AbortSignal) =>
    apiRequest(
      '/courts/' +
        encodeURIComponent(courtId) +
        '/reviews?' +
        new URLSearchParams({ page: String(page), size: '10' }),
      { auth: false, signal },
    ).then((data) =>
      parseResponse(
        z.object({
          averageStars: z.number().min(1).max(5).nullable(),
          reviews: pageSchema(reviewSchema),
        }),
        data,
      ),
    ),
  own: (bookingId: string, signal?: AbortSignal) =>
    apiRequest(ownPath(bookingId), { signal }).then((data) =>
      parseResponse(managedReviewSchema, data),
    ),
  create: (bookingId: string, courtId: string, stars: number, comment: string) =>
    apiRequest(ownPath(bookingId), { method: 'POST', json: { courtId, stars, comment } }).then(
      (data) => parseResponse(managedReviewSchema, data),
    ),
  edit: (id: string, version: number, stars: number, comment: string) =>
    apiRequest('/reviews/' + encodeURIComponent(id), {
      method: 'PUT',
      json: { version, stars, comment },
    }).then((data) => parseResponse(managedReviewSchema, data)),
  remove: (id: string, version: number) =>
    apiRequest<void>(
      '/reviews/' +
        encodeURIComponent(id) +
        '?' +
        new URLSearchParams({ version: String(version) }),
      { method: 'DELETE' },
    ),
  reply: (id: string, version: number, text: string) =>
    apiRequest('/provider/reviews/' + encodeURIComponent(id) + '/reply', {
      method: 'PUT',
      json: { version, text },
    }).then((data) => parseResponse(reviewSchema, data)),
}
