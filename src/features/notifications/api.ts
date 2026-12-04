import { z } from 'zod'
import { apiRequest } from '@/shared/api/client'
import { idSchema, instantSchema, pageSchema, parseResponse } from '@/shared/api/schema'

export const notificationSchema = z.object({
  id: idSchema,
  type: z.string(),
  title: z.string(),
  body: z.string(),
  resourceType: z.string(),
  resourceId: idSchema.nullable(),
  createdAt: instantSchema,
  readAt: instantSchema.nullable(),
})
export type Notification = z.infer<typeof notificationSchema>
export const notificationsApi = {
  list: (page = 0, signal?: AbortSignal) =>
    apiRequest('/notifications?' + new URLSearchParams({ page: String(page), size: '20' }), {
      signal,
    }).then((data) => parseResponse(pageSchema(notificationSchema), data)),
  unread: (signal?: AbortSignal) =>
    apiRequest('/notifications/unread-count', { signal }).then((data) =>
      parseResponse(z.object({ unreadCount: z.number().int().nonnegative() }), data),
    ),
  read: (id: string) =>
    apiRequest('/notifications/' + encodeURIComponent(id) + '/read', { method: 'PATCH' }).then(
      (data) => parseResponse(notificationSchema, data),
    ),
  readAll: () => apiRequest<null>('/notifications/read-all', { method: 'PATCH' }),
}
