import { z } from 'zod'
import { ApiError } from '@/shared/api/errors'

export type AdminOperation<T> = { idempotencyKey: string; request: T }
const storageKey = (userId: string, scope: string) =>
  `sports-booking.payment-admin:${userId}:${scope}`
export function readAdminOperation<T>(
  userId: string,
  scope: string,
  schema: z.ZodType<T>,
): AdminOperation<T> | null {
  try {
    const stored = localStorage.getItem(storageKey(userId, scope))
    if (!stored) return null
    const parsed = z
      .object({ idempotencyKey: z.string().min(1).max(100), request: schema })
      .safeParse(JSON.parse(stored))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}
export function saveAdminOperation<T>(
  userId: string,
  scope: string,
  request: T,
): AdminOperation<T> {
  const operation = { idempotencyKey: crypto.randomUUID(), request }
  try {
    localStorage.setItem(storageKey(userId, scope), JSON.stringify(operation))
  } catch {
    /* In-memory retry remains available. */
  }
  return operation
}
export function clearAdminOperation(userId: string, scope: string, expectedKey?: string) {
  try {
    if (
      expectedKey &&
      JSON.parse(localStorage.getItem(storageKey(userId, scope)) || 'null')?.idempotencyKey !==
        expectedKey
    )
      return
    localStorage.removeItem(storageKey(userId, scope))
  } catch {
    /* Storage may be unavailable. */
  }
}
export function uncertainAdminResult(error: unknown) {
  return (
    !(error instanceof ApiError) ||
    error.status >= 500 ||
    error.status === 0 ||
    error.code === 'SESSION_CHANGED' ||
    error.code === 'AUTHENTICATION_REQUIRED' ||
    error.code === 'PAYMENT_IDEMPOTENCY_REQUEST_IN_PROGRESS'
  )
}
