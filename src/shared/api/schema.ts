import { z } from 'zod'
import { ApiError } from './errors'
export const idSchema = z.string().min(1)
export const instantSchema = z
  .string()
  .refine((value) => Number.isFinite(Date.parse(value)), 'Invalid timestamp')
export const moneySchema = z.number().finite().nonnegative()
export const paginationSchema = z.object({
  page: z.number().int().nonnegative(),
  size: z.number().int().positive(),
  totalElements: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
  hasNext: z.boolean(),
  hasPrevious: z.boolean(),
})
export function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({ items: z.array(item), pagination: paginationSchema })
}
export function parseResponse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success)
    throw new ApiError(
      502,
      'INVALID_RESPONSE',
      'Dịch vụ trả về dữ liệu chưa hợp lệ. Vui lòng thử lại.',
    )
  return parsed.data
}
