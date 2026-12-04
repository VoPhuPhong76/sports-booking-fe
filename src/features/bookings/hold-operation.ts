import type { CreateBookingHoldRequest, CreateBookingVariables } from './types'
import { ApiError } from '@/shared/api/errors'
import { bookingsApi } from './api'
import { withCurrentUser } from '@/shared/auth/require-user'
import { z } from 'zod'

function storageKey(userId: string, courtId: string) {
  return `sports-booking.hold:${userId}:${courtId}`
}

function pendingJournalSize(userId: string): number {
  try {
    const keys = Object.keys(localStorage).filter((key) =>
      key.startsWith('sports-booking.hold:' + userId + ':'),
    )
    let retained = 0
    for (const key of keys) {
      try {
        const record = JSON.parse(localStorage.getItem(key) || 'null')
        const slots = JSON.parse(record?.signature || '{}').slots
        // A known booking remains available in history. Past selections cannot
        // be submitted again, so their operation receipt need not live forever.
        if (
          record?.bookingId &&
          Array.isArray(slots) &&
          slots.length &&
          slots.every((slot) => Date.parse(`${slot.date}T23:59:59+07:00`) < Date.now())
        ) {
          localStorage.removeItem(key)
          continue
        }
      } catch {
        /* Preserve uncertain or unreadable records. */
      }
      retained++
    }
    return retained
  } catch {
    return 0 /* Storage is unavailable; the component retains the operation. */
  }
}

function fingerprint(request: CreateBookingHoldRequest) {
  return JSON.stringify({
    courtId: request.courtId,
    slots: [...request.slots].sort((a, b) =>
      (a.date + a.startTime + a.endTime).localeCompare(b.date + b.startTime + b.endTime),
    ),
  })
}

export function readPendingHolds(userId: string, courtId: string): CreateBookingVariables[] {
  const requestSchema = z.object({
    courtId: z.literal(courtId),
    slots: z
      .array(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
          endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
        }),
      )
      .min(1)
      .max(20),
  })
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(storageKey(userId, courtId) + ':'))
      .flatMap((key) => {
        try {
          const record = JSON.parse(localStorage.getItem(key) || 'null')
          if (
            record?.bookingId ||
            typeof record?.idempotencyKey !== 'string' ||
            !record.idempotencyKey.trim() ||
            record.idempotencyKey.length > 100
          )
            return []
          const parsed = requestSchema.safeParse(JSON.parse(record.signature))
          if (!parsed.success || fingerprint(parsed.data) !== record.signature) return []
          return [{ request: parsed.data, idempotencyKey: record.idempotencyKey }]
        } catch {
          return []
        }
      })
  } catch {
    return []
  }
}

export function discardHoldOperation(userId: string, operation: CreateBookingVariables) {
  const key =
    storageKey(userId, operation.request.courtId) +
    ':' +
    encodeURIComponent(fingerprint(operation.request))
  try {
    const stored = JSON.parse(localStorage.getItem(key) || 'null')
    if (stored?.idempotencyKey === operation.idempotencyKey) localStorage.removeItem(key)
  } catch {
    /* Storage may be unavailable. */
  }
}

async function readOrCreateHoldOperation(
  userId: string,
  request: CreateBookingHoldRequest,
  previous: CreateBookingVariables | null,
): Promise<CreateBookingVariables> {
  const signature = fingerprint(request)
  const key = storageKey(userId, request.courtId) + ':' + encodeURIComponent(signature)
  if (previous && fingerprint(previous.request) === signature) return previous
  let idempotencyKey: string | undefined
  let bookingId: string | undefined
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(key) ||
        sessionStorage.getItem(storageKey(userId, request.courtId)) ||
        'null',
    )
    if (
      stored &&
      typeof stored === 'object' &&
      'signature' in stored &&
      stored.signature === signature &&
      'idempotencyKey' in stored &&
      typeof stored.idempotencyKey === 'string' &&
      stored.idempotencyKey.trim().length > 0 &&
      stored.idempotencyKey.length <= 100
    ) {
      idempotencyKey = stored.idempotencyKey
      if ('bookingId' in stored && typeof stored.bookingId === 'string')
        bookingId = stored.bookingId
    }
  } catch {
    // The operation also stays in the component when storage is unavailable.
  }
  if (idempotencyKey) {
    try {
      localStorage.setItem(key, JSON.stringify({ signature, idempotencyKey, bookingId }))
    } catch {
      /* In-memory retry remains available. */
    }
  }
  if (bookingId && idempotencyKey) {
    const booking = await withCurrentUser(userId, () => bookingsApi.detail(bookingId))
    if (!['CANCELLED', 'EXPIRED', 'COMPLETED'].includes(booking.status)) {
      return { request, idempotencyKey }
    }
    try {
      localStorage.removeItem(key)
    } catch {
      /* The current operation can still be replaced in memory. */
    }
    idempotencyKey = undefined
  }
  if (!idempotencyKey && pendingJournalSize(userId) >= 100) {
    throw new ApiError(
      409,
      'OPERATION_HISTORY_FULL',
      'Đã có nhiều yêu cầu giữ chỗ cần kiểm tra. Vui lòng xem lịch đặt trước khi tạo thêm.',
    )
  }
  idempotencyKey ??= crypto.randomUUID()
  try {
    localStorage.setItem(key, JSON.stringify({ signature, idempotencyKey }))
  } catch {
    // Retrying within the current page still reuses the in-memory operation.
  }
  return { request, idempotencyKey }
}

export function recordHoldResult(
  userId: string,
  operation: CreateBookingVariables,
  bookingId: string,
  terminal: boolean,
) {
  const key =
    storageKey(userId, operation.request.courtId) +
    ':' +
    encodeURIComponent(fingerprint(operation.request))
  try {
    const stored = JSON.parse(localStorage.getItem(key) || 'null')
    if (stored?.idempotencyKey !== operation.idempotencyKey) return
    if (terminal) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify({ ...stored, bookingId }))
  } catch {
    // Storage may be unavailable. The current page can still finish the hold.
  }
}

export async function getHoldOperation(
  userId: string,
  request: CreateBookingHoldRequest,
  previous: CreateBookingVariables | null,
): Promise<CreateBookingVariables> {
  const run = () => readOrCreateHoldOperation(userId, request, previous)
  return navigator.locks
    ? navigator.locks.request(
        'sports-booking.hold:' + userId + ':' + request.courtId,
        { signal: AbortSignal.timeout(30000) },
        run,
      )
    : run()
}
