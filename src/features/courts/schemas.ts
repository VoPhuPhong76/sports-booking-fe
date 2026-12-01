import { z } from 'zod'
import { idSchema as id, moneySchema as money, pageSchema } from '@/shared/api/schema'
export const sportSchema = z.object({
  id,
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  imageUrl: z.string().nullish(),
})
export const courtImageSchema = z.object({
  id,
  url: z.string(),
  cover: z.boolean(),
  displayOrder: z.number().int(),
})
export const courtSchema = z.object({
  id,
  ownerId: id,
  sportId: id,
  sportName: z.string(),
  name: z.string(),
  address: z.string(),
  city: z.string(),
  ward: z.string().nullable(),
  description: z.string().nullable(),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE']),
  amenities: z.array(z.string()),
  rules: z.string().nullable(),
  images: z.array(courtImageSchema),
  coverImageUrl: z.string().nullable(),
})
export const courtPageSchema = pageSchema(courtSchema)
export const sportsSchema = z.array(sportSchema)
export const scheduleSchema = z.object({
  courtId: id,
  date: z.string(),
  currency: z.string().length(3),
  slots: z.array(
    z.object({
      startTime: z.string(),
      endTime: z.string(),
      totalPrice: money.nullable(),
      priceConfigured: z.boolean(),
      closed: z.boolean(),
    }),
  ),
})
