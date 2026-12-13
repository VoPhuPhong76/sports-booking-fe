import { z } from 'zod'
import { instantSchema, moneySchema, pageSchema } from '@/shared/api/schema'

const id = z.uuid()
const currency = z.string().regex(/^[A-Z]{3}$/)
export const actionSchema = z.object({
  actionId: id,
  type: z.enum(['CREATE_BOOKING', 'CANCEL_BOOKING', 'PAYMENT_CHECKOUT']),
  status: z.enum(['PENDING_CONFIRMATION', 'EXECUTED', 'REJECTED', 'EXPIRED', 'STALE', 'FAILED']),
  createdAt: instantSchema,
  expiresAt: instantSchema,
  data: z
    .object({
      courtId: id.nullable(),
      courtName: z.string().nullable(),
      bookingId: id.nullable(),
      bookingCode: z.string().nullable(),
      slots: z.array(
        z.object({
          courtId: id,
          date: z.string(),
          startTime: z.string(),
          endTime: z.string(),
          amount: moneySchema,
        }),
      ),
      totalAmount: moneySchema.nullable(),
      currency: currency.nullable(),
      bookingStatus: z.string().nullable(),
      paymentMethod: z.string().nullable(),
      checkoutMode: z.string().nullable(),
      cancellationReason: z.string().nullable(),
      notice: z.string().nullable(),
    })
    .nullable(),
})
export const decisionSchema = z.object({
  action: actionSchema,
  resolvedAt: instantSchema.nullable(),
  errorCode: z.string().nullable(),
  result: z
    .object({
      bookingId: id.optional(),
      bookingCode: z.string().optional(),
      paymentId: id.optional(),
      attemptId: id.optional(),
      status: z.string().optional(),
      bookingStatus: z.string().optional(),
      totalAmount: moneySchema.optional(),
      amount: moneySchema.optional(),
      currency: currency.optional(),
      holdExpiresAt: instantSchema.nullable().optional(),
      expiresAt: instantSchema.nullable().optional(),
    })
    .passthrough()
    .nullable(),
})
export const runSchema = z.object({
  conversationId: id,
  clientMessageId: id,
  runId: id,
  status: z.enum(['PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED']),
  message: z.string().nullable(),
  actions: z.array(actionSchema),
  errorCode: z.string().nullable(),
})
export const conversationSchema = z.object({
  id,
  createdAt: instantSchema,
  updatedAt: instantSchema,
  lastMessageSequence: z.number(),
})
export const messageSchema = z.object({
  id,
  runId: id,
  sequenceNumber: z.number(),
  role: z.enum(['USER', 'ASSISTANT']),
  content: z.string(),
  createdAt: instantSchema,
})
export const conversationPageSchema = pageSchema(conversationSchema)
export const messagePageSchema = pageSchema(messageSchema)
export const eventSchema = z.object({
  type: z.string(),
  conversationId: id.nullable(),
  runId: id.nullable(),
  data: z.unknown(),
})
export type ChatRequest = {
  conversationId: string | null
  clientMessageId: string
  message: string
}
export type ChatRun = z.infer<typeof runSchema>
export type ChatEvent = z.infer<typeof eventSchema>
export type Action = z.infer<typeof actionSchema>
export type ActionDecision = z.infer<typeof decisionSchema>
export type ChatMessage = z.infer<typeof messageSchema>
