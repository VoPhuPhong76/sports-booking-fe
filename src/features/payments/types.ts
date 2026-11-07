import type { PageResponse } from '@/shared/api/types'

export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'EXPIRED' | 'CANCELLED'
export type PaymentMethod = 'BANK_TRANSFER' | 'NAPAS_BANK_TRANSFER'
export type PaymentProvider = 'SEPAY'
export type PaymentAttemptStatus =
  'PREPARED' | 'PENDING' | 'UNKNOWN' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'EXPIRED'
export type PaymentResolutionStatus = 'PENDING' | 'APPLIED' | 'REVIEW_REQUIRED' | 'RESOLVED'
export type PaymentRefundStatus =
  'REQUESTED' | 'PROCESSING' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'

export interface PaymentAttempt {
  id: string
  attemptNumber: number
  provider: PaymentProvider
  invoiceNumber: string
  providerOrderId: string | null
  providerOrderStatus: string | null
  // Gateway read models can report methods beyond the create-request allowlist.
  paymentMethod: string | null
  amount: number
  currency: string
  status: PaymentAttemptStatus
  expiresAt: string
  lastReconciledAt: string | null
  nextReconcileAt: string | null
  version: number
  createdAt: string
}

export interface PaymentTransaction {
  id: string
  paymentId: string | null
  paymentAttemptId: string | null
  provider: PaymentProvider
  providerTransactionId: string
  providerTransactionReference: string | null
  transactionType: string
  providerStatus: string
  paymentMethod: string | null
  amount: number
  currency: string
  occurredAt: string | null
  receivedAt: string
  resolutionStatus: PaymentResolutionStatus
  resolutionReason: string | null
  resolvedBy: string | null
  resolvedAt: string | null
  version: number
}

export interface PaymentRefundSummary {
  id: string
  paymentTransactionId: string
  amount: number
  currency: string
  status: PaymentRefundStatus
  completedAt: string | null
  createdAt: string
}

export interface Payment {
  id: string
  bookingId: string
  amount: number
  currency: string
  status: PaymentStatus
  expiresAt: string
  settledTransactionId: string | null
  settledAt: string | null
  // Eligibility at read time, not authorization or a guarantee for a later POST.
  canResumeCheckout: boolean
  version: number
  createdAt: string
  updatedAt: string
  attempts: PaymentAttempt[]
  transactions: PaymentTransaction[]
  refunds: PaymentRefundSummary[]
}

export interface CheckoutForm {
  action: string
  method: 'POST'
  fields: { name: string; value: string }[]
}

export interface PaymentCheckoutResponse {
  paymentId: string
  attemptId: string
  status: PaymentStatus
  amount: number
  currency: string
  expiresAt: string
  checkout: CheckoutForm
}

export interface CreatePaymentRequest {
  paymentMethod?: PaymentMethod | null
}

export interface PaymentFilters {
  bookingId?: string
  customerId?: string
  status?: PaymentStatus
  from?: string
  to?: string
  page?: number
  size?: number
}

export type PaymentPage = PageResponse<Payment>

export interface CreatePaymentVariables {
  bookingId: string
  request?: CreatePaymentRequest
  // The caller owns this key; retries must reuse it with the same request.
  idempotencyKey: string
}
