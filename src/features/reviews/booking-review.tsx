import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { withCurrentUser } from '@/shared/auth/require-user'
import { session } from '@/shared/auth/session'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { Button } from '@/shared/components/button'
import { ErrorState, SectionLoadingState } from '@/shared/components/page-state'
import type { Booking } from '@/features/bookings/types'
import { reviewsApi } from './api'

export function BookingReview({ booking }: { booking: Booking }) {
  const { user } = useAuth()
  if (
    !user?.roles.includes('CUSTOMER') ||
    user.id !== booking.customerId ||
    booking.status !== 'COMPLETED'
  )
    return null
  return <OwnReview key={user.id + ':' + booking.id} booking={booking} userId={user.id} />
}
function OwnReview({ booking, userId }: { booking: Booking; userId: string }) {
  const client = useQueryClient()
  const key = ['booking-review', userId, booking.id]
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => withCurrentUser(userId, () => reviewsApi.own(booking.id, signal)),
    retry: false,
    staleTime: 0,
  })
  const tombstone = 'sports-booking.review-deleted:' + userId + ':' + booking.id
  const [deleted, setDeleted] = useState(() => {
    try {
      return localStorage.getItem(tombstone) === 'true'
    } catch {
      return false
    }
  })
  const [message, setMessage] = useState('')
  const mutation = useMutation({
    mutationFn: (
      request:
        { kind: 'save'; courtId: string; stars: number; comment: string } | { kind: 'delete' },
    ) =>
      withCurrentUser(userId, async () => {
        if (request.kind === 'delete') {
          if (!query.data) return
          await reviewsApi.remove(query.data.review.id, query.data.review.version)
          return null
        }
        return query.data
          ? reviewsApi.edit(
              query.data.review.id,
              query.data.review.version,
              request.stars,
              request.comment,
            )
          : reviewsApi.create(booking.id, request.courtId, request.stars, request.comment)
      }),
    retry: false,
    onSuccess: async (data, request) => {
      if (session.getSnapshot().user?.id !== userId) return
      if (request.kind === 'delete') {
        setDeleted(true)
        try {
          localStorage.setItem(tombstone, 'true')
        } catch {
          /* The page retains deletion state. */
        }
      }
      if (data) client.setQueryData(key, data)
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        ...[...new Set(booking.slots.map((slot) => slot.courtId))].map((id) =>
          client.invalidateQueries({ queryKey: ['court-reviews', id] }),
        ),
      ])
    },
  })
  async function save(request: { courtId: string; stars: number; comment: string }) {
    setMessage('')
    try {
      await mutation.mutateAsync({ kind: 'save', ...request })
    } catch (error) {
      await handleError(error)
    }
  }
  async function remove() {
    setMessage('')
    try {
      await mutation.mutateAsync({ kind: 'delete' })
    } catch (error) {
      await handleError(error)
    }
  }
  async function handleError(error: unknown) {
    setMessage(
      error instanceof ApiError && error.code === 'REVIEW_CONFLICT'
        ? 'Đánh giá đã được cập nhật. Kiểm tra phiên bản mới trước khi gửi lại.'
        : errorMessage(error),
    )
    const latest = await query.refetch()
    if (error instanceof ApiError && error.code === 'REVIEW_ALREADY_EXISTS' && !latest.data)
      setDeleted(true)
  }
  const missing = query.error instanceof ApiError && query.error.status === 404
  return (
    <section className="content-panel workflow-panel" aria-label="Đánh giá lượt đặt sân">
      <h2>Đánh giá trải nghiệm của bạn</h2>
      {query.isPending ? (
        <SectionLoadingState label="Đang tải đánh giá…" />
      ) : query.isError && !missing ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : deleted ? (
        <p>
          Đánh giá đã được xóa hoặc lượt đặt đã có đánh giá. Mỗi lượt đặt chỉ được đánh giá một lần.
        </p>
      ) : (
        <>
          {query.data?.hidden && (
            <p>Đánh giá đang được ẩn bởi quản trị viên. {query.data.reason}</p>
          )}
          <ReviewForm
            key={query.data?.review.id || 'new'}
            courtIds={[...new Set(booking.slots.map((slot) => slot.courtId))]}
            initial={query.data?.review}
            disabled={mutation.isPending || query.isFetching}
            save={save}
            remove={query.data ? remove : undefined}
          />
        </>
      )}
      {message && <p role="alert">{message}</p>}
    </section>
  )
}
function ReviewForm({
  courtIds,
  initial,
  disabled,
  save,
  remove,
}: {
  courtIds: string[]
  initial?: { courtId: string; stars: number; comment: string; reply: string | null }
  disabled: boolean
  save: (request: { courtId: string; stars: number; comment: string }) => Promise<void>
  remove?: () => Promise<void>
}) {
  const [courtId, setCourtId] = useState(initial?.courtId || courtIds[0] || '')
  const [stars, setStars] = useState(initial?.stars || 5)
  const [comment, setComment] = useState(initial?.comment || '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const submitting = useRef(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || disabled || !comment.trim() || comment.trim().length > 2000) return
    submitting.current = true
    try {
      await save({ courtId, stars, comment: comment.trim() })
    } finally {
      submitting.current = false
    }
  }
  return (
    <form className="workflow-stack" onSubmit={(event) => void submit(event)}>
      <fieldset className="workflow-fields" disabled={disabled}>
        {courtIds.length > 1 && (
          <label className="form-field">
            Sân đánh giá
            <select
              value={courtId}
              onChange={(event) => setCourtId(event.target.value)}
              disabled={Boolean(initial)}
            >
              {courtIds.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="form-field">
          Số sao
          <select
            aria-label="Số sao"
            value={stars}
            onChange={(event) => setStars(Number(event.target.value))}
          >
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>
                {value} sao
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          Nhận xét
          <textarea
            aria-label="Nhận xét"
            required
            maxLength={2000}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </label>
      </fieldset>
      {initial?.reply && <p>Phản hồi từ chủ sân: {initial.reply}</p>}
      <div className="workflow-actions">
        <Button type="submit" disabled={disabled || !comment.trim()}>
          {initial ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}
        </Button>
        {remove && (
          <Button variant="danger" disabled={disabled} onClick={() => setConfirmDelete(true)}>
            Xóa đánh giá
          </Button>
        )}
      </div>
      {confirmDelete && (
        <div className="workflow-stack">
          <p>Xóa đánh giá? Sau khi xóa, bạn không thể tạo đánh giá khác cho lượt đặt này.</p>
          <div className="workflow-actions">
            <Button variant="danger" disabled={disabled} onClick={() => void remove?.()}>
              Xác nhận xóa đánh giá
            </Button>
            <Button variant="secondary" disabled={disabled} onClick={() => setConfirmDelete(false)}>
              Giữ đánh giá
            </Button>
          </div>
        </div>
      )}
    </form>
  )
}
