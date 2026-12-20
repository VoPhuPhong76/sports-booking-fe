import { z } from 'zod'
import { sportSchema } from '@/features/courts/schemas'
import { apiRequest } from '@/shared/api/client'
import { assetUrl } from '@/shared/utils/assets'

export const sportStatus = z.enum(['ACTIVE', 'INACTIVE'])
const managedSport = sportSchema.extend({
  status: sportStatus,
  imageUrl: z.string().nullable(),
})

export type ManagedSport = z.infer<typeof managedSport>
export type SportStatus = z.infer<typeof sportStatus>
export type SportFields = Pick<ManagedSport, 'code' | 'name' | 'description' | 'status'>

export const sportsAdminApi = {
  async list(keyword: string, status: string, expectedUserId: string, signal: AbortSignal) {
    const params = new URLSearchParams()
    if (keyword) params.set('keyword', keyword)
    if (status) params.set('status', status)
    return z
      .array(managedSport)
      .parse(await apiRequest('/admin/sports?' + params, { expectedUserId, signal }))
  },
  async detail(id: string, expectedUserId: string, signal: AbortSignal) {
    return managedSport.parse(await apiRequest('/admin/sports/' + id, { expectedUserId, signal }))
  },
  async create(fields: SportFields, expectedUserId: string) {
    return managedSport.parse(
      await apiRequest('/sports', { method: 'POST', json: fields, expectedUserId }),
    )
  },
  async update(
    id: string,
    fields: Partial<SportFields> & { uploadId?: string; removeImage?: boolean },
    expectedUserId: string,
  ) {
    return managedSport.parse(
      await apiRequest('/sports/' + id, { method: 'PATCH', json: fields, expectedUserId }),
    )
  },
  remove(id: string, expectedUserId: string) {
    return apiRequest<void>('/sports/' + id, { method: 'DELETE', expectedUserId })
  },
  async image(path: string, expectedUserId: string, signal: AbortSignal) {
    if (/^https?:\/\//i.test(path)) return assetUrl(path)
    const data = z
      .object({ url: z.url({ protocol: /^https?$/ }) })
      .parse(await apiRequest(path.replace(/^\/api\/v1/, ''), { expectedUserId, signal }))
    return data.url
  },
}
