import { z } from 'zod'
import { apiRequest } from '@/shared/api/client'
import {
  idSchema,
  instantSchema,
  moneySchema,
  pageSchema,
  parseResponse,
} from '@/shared/api/schema'

export const refundStatusSchema = z.enum([
  'REQUESTED',
  'PROCESSING',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
])
export const refundSchema = z.object({
  id: idSchema,
  paymentId: idSchema,
  paymentTransactionId: idSchema,
  amount: moneySchema,
  currency: z.string().length(3),
  status: refundStatusSchema,
  reason: z.string(),
  requestedBy: idSchema,
  processedBy: idSchema.nullable(),
  processingStartedAt: instantSchema.nullable(),
  completedAt: instantSchema.nullable(),
  refundReference: z.string().nullable(),
  evidenceAssetId: idSchema.nullable(),
  adminNote: z.string().nullable(),
  version: z.number().int().nonnegative(),
  createdAt: instantSchema,
  updatedAt: instantSchema,
})
export const createRefundSchema = z.object({
  paymentId: z.uuid(),
  paymentTransactionId: z.uuid(),
  amount: z.number().int().min(1).max(9_999_999_999_999),
  reason: z.string().trim().min(1).max(1000),
})
export const completeRefundSchema = z.object({
  version: z.number().int().nonnegative(),
  refundReference: z.string().trim().min(1).max(255),
  evidenceAssetId: z.uuid().nullable().optional(),
  adminNote: z.string().max(2000).nullable().optional(),
})
export type Refund = z.infer<typeof refundSchema>
export type CreateRefund = z.infer<typeof createRefundSchema>
export type CompleteRefund = z.infer<typeof completeRefundSchema>
export type RefundFilters = {
  paymentId?: string
  paymentTransactionId?: string
  status?: z.infer<typeof refundStatusSchema>
  from?: string
  to?: string
  page?: number
  size?: number
}
const path = (id: string) => '/payments/refunds/' + encodeURIComponent(id)
export const paymentAdminApi = {
  reconcile: (id: string) =>
    apiRequest('/payments/' + encodeURIComponent(id) + '/reconciliation', { method: 'POST' }).then(
      (data) =>
        parseResponse(
          z.object({ paymentId: idSchema, attemptId: idSchema, requestedAt: instantSchema }),
          data,
        ),
    ),
  refunds: (filters: RefundFilters, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params.set(key, String(value))
    })
    return apiRequest('/payments/refunds?' + params, { signal }).then((data) =>
      parseResponse(pageSchema(refundSchema), data),
    )
  },
  refund: (id: string, signal?: AbortSignal) =>
    apiRequest(path(id), { signal }).then((data) => parseResponse(refundSchema, data)),
  createRefund: (request: CreateRefund, key: string) =>
    apiRequest('/payments/refunds', {
      method: 'POST',
      json: request,
      headers: { 'Idempotency-Key': key },
    }).then((data) => parseResponse(refundSchema, data)),
  startRefund: (id: string, version: number) =>
    apiRequest(path(id) + '/processing', { method: 'POST', json: { version } }).then((data) =>
      parseResponse(refundSchema, data),
    ),
  completeRefund: (id: string, request: CompleteRefund, key: string) =>
    apiRequest(path(id) + '/completion', {
      method: 'POST',
      json: request,
      headers: { 'Idempotency-Key': key },
    }).then((data) => parseResponse(refundSchema, data)),
  decideRefund: (
    id: string,
    action: 'rejection' | 'cancellation',
    version: number,
    reason: string,
  ) =>
    apiRequest(path(id) + '/' + action, { method: 'POST', json: { version, reason } }).then(
      (data) => parseResponse(refundSchema, data),
    ),
}
