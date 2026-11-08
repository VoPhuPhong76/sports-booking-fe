import { z } from 'zod'
import {
  idSchema as id,
  instantSchema as instant,
  moneySchema as money,
  pageSchema,
} from '@/shared/api/schema'
import type { Payment, PaymentCheckoutResponse } from './types'
const status = z.enum(['PENDING', 'SUCCEEDED', 'EXPIRED', 'CANCELLED'])
const currency = z.string().length(3)
const version = z.number().int().nonnegative()
export const paymentSchema: z.ZodType<Payment> = z.object({
  id,
  bookingId: id,
  amount: money,
  currency,
  status,
  expiresAt: instant,
  settledTransactionId: id.nullable(),
  settledAt: instant.nullable(),
  canResumeCheckout: z.boolean(),
  version,
  createdAt: instant,
  updatedAt: instant,
  attempts: z.array(
    z.object({
      id,
      attemptNumber: z.number().int().positive(),
      provider: z.literal('SEPAY'),
      invoiceNumber: id,
      providerOrderId: z.string().nullable(),
      providerOrderStatus: z.string().nullable(),
      paymentMethod: z.string().nullable(),
      amount: money,
      currency,
      status: z.enum([
        'PREPARED',
        'PENDING',
        'UNKNOWN',
        'SUCCEEDED',
        'FAILED',
        'CANCELLED',
        'EXPIRED',
      ]),
      expiresAt: instant,
      lastReconciledAt: instant.nullable(),
      nextReconcileAt: instant.nullable(),
      version,
      createdAt: instant,
    }),
  ),
  transactions: z.array(
    z.object({
      id,
      paymentId: id.nullable(),
      paymentAttemptId: id.nullable(),
      provider: z.literal('SEPAY'),
      providerTransactionId: id,
      providerTransactionReference: z.string().nullable(),
      transactionType: z.string(),
      providerStatus: z.string(),
      paymentMethod: z.string().nullable(),
      amount: money,
      currency,
      occurredAt: instant.nullable(),
      receivedAt: instant,
      resolutionStatus: z.enum(['PENDING', 'APPLIED', 'REVIEW_REQUIRED', 'RESOLVED']),
      resolutionReason: z.string().nullable(),
      resolvedBy: id.nullable(),
      resolvedAt: instant.nullable(),
      version,
    }),
  ),
  refunds: z.array(
    z.object({
      id,
      paymentTransactionId: id,
      amount: money,
      currency,
      status: z.enum(['REQUESTED', 'PROCESSING', 'COMPLETED', 'REJECTED', 'CANCELLED']),
      completedAt: instant.nullable(),
      createdAt: instant,
    }),
  ),
})
export const checkoutSchema: z.ZodType<PaymentCheckoutResponse> = z.object({
  paymentId: id,
  attemptId: id,
  status,
  amount: money,
  currency,
  expiresAt: instant,
  checkout: z.object({
    action: z.string(),
    method: z.literal('POST'),
    fields: z.array(z.object({ name: id, value: z.string() })).min(1),
  }),
})
export const paymentPageSchema = pageSchema(paymentSchema)
export const paymentsSchema = z.array(paymentSchema)
