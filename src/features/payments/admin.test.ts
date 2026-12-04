import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paymentAdminApi, createRefundSchema } from './admin-api'
import {
  clearAdminOperation,
  readAdminOperation,
  saveAdminOperation,
  uncertainAdminResult,
} from './admin-operation'
import { ApiError } from '@/shared/api/errors'
import { storageUrl } from '@/shared/uploads/storage-url'

const paymentId = '11111111-1111-4111-8111-111111111111'
const receiptId = '22222222-2222-4222-8222-222222222222'
const refund = {
  id: 'refund-id',
  paymentId,
  paymentTransactionId: receiptId,
  amount: 100000,
  currency: 'VND',
  status: 'REQUESTED',
  reason: 'Refund reason',
  requestedBy: 'admin',
  processedBy: null,
  processingStartedAt: null,
  completedAt: null,
  refundReference: null,
  evidenceAssetId: null,
  adminNote: null,
  version: 3,
  createdAt: '2030-01-01T00:00:00Z',
  updatedAt: '2030-01-01T00:00:00Z',
}
beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('admin financial contracts', () => {
  it('preserves refund creation/completion keys, versions and exact bodies on all transitions', async () => {
    const fetcher = vi
      .fn()
      .mockImplementation(async () => Response.json({ code: 'SUCCESS', data: refund }))
    vi.stubGlobal('fetch', fetcher)
    const request = {
      paymentId,
      paymentTransactionId: receiptId,
      amount: 100000,
      reason: 'Refund reason',
    }
    await paymentAdminApi.createRefund(request, 'create-key')
    await paymentAdminApi.startRefund('refund/id', 3)
    await paymentAdminApi.completeRefund(
      'refund/id',
      { version: 4, refundReference: 'TRANSFER-1', evidenceAssetId: receiptId, adminNote: 'Done' },
      'complete-key',
    )
    await paymentAdminApi.decideRefund('refund/id', 'rejection', 3, 'Not eligible')
    await paymentAdminApi.decideRefund('refund/id', 'cancellation', 3, 'Duplicate')
    await paymentAdminApi.refund('refund/id')
    const calls = fetcher.mock.calls as [string, RequestInit][]
    expect(new Headers(calls[0][1].headers).get('Idempotency-Key')).toBe('create-key')
    expect(JSON.parse(calls[0][1].body as string)).toEqual(request)
    expect(JSON.parse(calls[1][1].body as string)).toEqual({ version: 3 })
    expect(new Headers(calls[2][1].headers).get('Idempotency-Key')).toBe('complete-key')
    expect(JSON.parse(calls[2][1].body as string)).toEqual({
      version: 4,
      refundReference: 'TRANSFER-1',
      evidenceAssetId: receiptId,
      adminNote: 'Done',
    })
    expect(calls.slice(1).map(([url]) => new URL(url).pathname)).toEqual([
      '/api/v1/payments/refunds/refund%2Fid/processing',
      '/api/v1/payments/refunds/refund%2Fid/completion',
      '/api/v1/payments/refunds/refund%2Fid/rejection',
      '/api/v1/payments/refunds/refund%2Fid/cancellation',
      '/api/v1/payments/refunds/refund%2Fid',
    ])
  })
  it('keeps filter boundaries and accepts reconciliation as an acknowledgement', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          {
            code: 'SUCCESS',
            data: { paymentId, attemptId: 'attempt', requestedAt: refund.createdAt },
          },
          { status: 202 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json({
          code: 'SUCCESS',
          data: {
            items: [],
            pagination: {
              page: 0,
              size: 20,
              totalElements: 0,
              totalPages: 0,
              hasNext: false,
              hasPrevious: false,
            },
          },
        }),
      )
    vi.stubGlobal('fetch', fetcher)
    await paymentAdminApi.reconcile('payment/id')
    await paymentAdminApi.refunds({
      paymentId,
      paymentTransactionId: receiptId,
      status: 'PROCESSING',
      from: '2030-01-01T00:00:00+07:00',
      page: 0,
    })
    expect(fetcher.mock.calls[0][0]).toContain('/payments/payment%2Fid/reconciliation')
    const params = new URL(fetcher.mock.calls[1][0]).searchParams
    expect(params.get('from')).toBe('2030-01-01T00:00:00+07:00')
    expect(params.get('page')).toBe('0')
    expect(params.get('paymentTransactionId')).toBe(receiptId)
  })
  it('recovers an immutable pending financial operation across reloads and separates accounts/scopes', () => {
    const request = {
      paymentId,
      paymentTransactionId: receiptId,
      amount: 100000,
      reason: 'Refund reason',
    }
    const operation = saveAdminOperation('admin-a', 'create', request)
    expect(readAdminOperation('admin-a', 'create', createRefundSchema)).toEqual(operation)
    expect(readAdminOperation('admin-b', 'create', createRefundSchema)).toBeNull()
    expect(readAdminOperation('admin-a', 'other', createRefundSchema)).toBeNull()
    expect(uncertainAdminResult(new ApiError(503, 'UNAVAILABLE', ''))).toBe(true)
    expect(uncertainAdminResult(new ApiError(401, 'SESSION_CHANGED', ''))).toBe(true)
    expect(uncertainAdminResult(new ApiError(409, 'OPTIMISTIC_LOCK_CONFLICT', ''))).toBe(false)
    clearAdminOperation('admin-a', 'create')
    expect(readAdminOperation('admin-a', 'create', createRefundSchema)).toBeNull()
  })
  it.each([
    'https://account.r2.cloudflarestorage.com/bucket/key?signature=x',
    'https://images.s3.ap-southeast-1.amazonaws.com/key?X-Amz-Signature=x',
    'https://s3.ap-southeast-1.amazonaws.com/images/key',
  ])('accepts supported signed storage URLs: %s', (url) => expect(storageUrl(url).href).toBe(url))
  it.each([
    'https://evil.example/key',
    'https://bucket.s3.amazonaws.com.evil.example/key',
    'http://images.s3.amazonaws.com/key',
    'https://user:password@images.s3.amazonaws.com/key',
  ])('rejects invalid storage targets: %s', (url) => expect(() => storageUrl(url)).toThrow())
})
