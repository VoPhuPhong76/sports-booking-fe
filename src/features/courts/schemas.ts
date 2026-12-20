import { z } from 'zod'
import { idSchema as id, moneySchema as money, pageSchema } from '@/shared/api/schema'
export const sportSchema = z.object({
  id,
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  imageUrl: z.string().nullish(),
})
const imageVariantSchema = z.object({
  url: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  sizeBytes: z.number().int().positive(),
  contentType: z.string(),
})
export const courtImageSchema = z.object({
  id,
  url: z.string(),
  cover: z.boolean(),
  displayOrder: z.number().int(),
  variants: z
    .object({
      thumbnail: imageVariantSchema.optional(),
      card: imageVariantSchema.optional(),
      detail: imageVariantSchema.optional(),
    })
    .optional(),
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
  version: z.number().int().nonnegative().optional(),
  amenities: z.array(z.string()),
  rules: z.string().nullable(),
  images: z.array(courtImageSchema),
  coverImageUrl: z.string().nullable(),
  location: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .nullish(),
  cardDetails: z
    .object({
      date: z.string(),
      openingTime: z.string().nullable(),
      closingTime: z.string().nullable(),
      minPricePerHour: money.nullable(),
      maxPricePerHour: money.nullable(),
    })
    .nullish(),
})
export const courtPageSchema = pageSchema(courtSchema)
export const sportsSchema = z.array(sportSchema)
const scheduleSlotSchema = z.object({
  startTime: z.string(),
  endTime: z.string(),
  totalPrice: money.nullable(),
  priceConfigured: z.boolean(),
  closed: z.boolean(),
})
export const scheduleSchema = z.object({
  courtId: id,
  date: z.string(),
  currency: z.string().length(3),
  slots: z.array(scheduleSlotSchema),
})
export const availabilitySchema = scheduleSchema.extend({
  slots: z.array(
    scheduleSlotSchema
      .extend({
        available: z.boolean(),
        unavailableReason: z
          .enum(['BOOKED', 'PENDING_PAYMENT', 'HELD', 'PAST', 'CLOSED', 'PRICE_NOT_CONFIGURED'])
          .nullable(),
      })
      .refine((slot) => slot.available === (slot.unavailableReason === null), {
        message: 'Availability must match the unavailable reason',
      }),
  ),
})
