import { z } from 'zod'
import {
  idSchema as id,
  instantSchema as instant,
  moneySchema as money,
  pageSchema,
} from '@/shared/api/schema'
import type { Booking } from './types'
const status = z.enum(['HELD', 'PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'COMPLETED'])
export const bookingSchema: z.ZodType<Booking> = z.object({
  id,
  bookingCode: id,
  customerId: id,
  totalAmount: money,
  currency: z.string().length(3),
  status,
  holdExpiresAt: instant,
  confirmedAt: instant.nullable(),
  cancelledBy: id.nullable(),
  cancelledAt: instant.nullable(),
  cancellationReason: z.string().nullable(),
  completedAt: instant.nullable(),
  version: z.number().int().nonnegative(),
  createdAt: instant,
  slots: z.array(
    z.object({
      id,
      courtId: id,
      startAt: instant,
      endAt: instant,
      priceAmount: money,
      currency: z.string().length(3),
      status,
      version: z.number().int().nonnegative(),
    }),
  ),
})
export const bookingPageSchema = pageSchema(bookingSchema)
