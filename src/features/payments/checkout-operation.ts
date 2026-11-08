import { z } from 'zod'
import type { CreatePaymentVariables, PaymentMethod } from './types'

const operationSchema = z.object({
  bookingId: z.string().min(1),
  idempotencyKey: z.string().min(1).max(100),
  request: z.object({ paymentMethod: z.enum(['BANK_TRANSFER', 'NAPAS_BANK_TRANSFER']).optional() }),
  previousAttemptId: z.string().nullable(),
})

export type CheckoutOperation = z.infer<typeof operationSchema> & CreatePaymentVariables

function storageKey(userId: string, bookingId: string) {
  return `sports-booking.checkout:${userId}:${bookingId}`
}

export function readCheckoutOperation(userId: string, bookingId: string): CheckoutOperation | null {
  try {
    const result = operationSchema.safeParse(
      JSON.parse(sessionStorage.getItem(storageKey(userId, bookingId)) || 'null'),
    )
    return result.success && result.data.bookingId === bookingId ? result.data : null
  } catch {
    return null
  }
}

export function getCheckoutOperation(
  userId: string,
  bookingId: string,
  paymentMethod: PaymentMethod | '',
  previousAttemptId: string | null,
  previous: CheckoutOperation | null,
): CheckoutOperation {
  const stored = previous || readCheckoutOperation(userId, bookingId)
  if (
    stored?.bookingId === bookingId &&
    (stored.request.paymentMethod || '') === paymentMethod &&
    stored.previousAttemptId === previousAttemptId
  )
    return stored
  const operation: CheckoutOperation = {
    bookingId,
    idempotencyKey: crypto.randomUUID(),
    previousAttemptId,
    request: paymentMethod ? { paymentMethod } : {},
  }
  try {
    sessionStorage.setItem(storageKey(userId, bookingId), JSON.stringify(operation))
  } catch {
    // The current component also retains the operation when storage is unavailable.
  }
  return operation
}
