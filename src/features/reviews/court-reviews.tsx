import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { withCurrentUser } from '@/shared/auth/require-user'
import { session } from '@/shared/auth/session'
import { Button } from '@/shared/components/button'
import { SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { formatBookingTime } from '@/features/bookings/presentation'
import { reviewsApi, type Review } from './api'

export function CourtReviews({ courtId, ownerId }: { courtId: string; ownerId: string }) {
  const [page, setPage] = useState(0)
  const { user } = useAuth()
  const query = useQuery({
    queryKey: ['court-reviews', courtId, page],
    queryFn: ({ signal }) => reviewsApi.list(courtId, page, signal),
  })
  const canReply = user?.roles.includes('PROVIDER') && user.id === ownerId
  usePageLoading(query.isLoading)
  return (
    <section className="content-panel workflow-panel" aria-label="Đánh giá sân">
      <h2>Đánh giá từ khách đã chơi</h2>
      {query.isPending ? (
        <SectionLoadingState label="Đang tải đánh giá…" />
      ) : query.isError ? (
        <div>
          <p>Chưa tải được đánh giá sân.</p>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Tải lại đánh giá
          </Button>
        </div>
      ) : (
        <>
          <p>
            {query.data.averageStars === null
              ? 'Chưa có điểm đánh giá'
              : `${query.data.averageStars.toFixed(1)}/5 sao`}{' '}
            · {query.data.reviews.pagination.totalElements} đánh giá
          </p>
          {query.data.reviews.items.map((review) => (
            <article className="workflow-panel review-entry" key={review.id}>
              <h3>{review.stars}/5 sao</h3>
              <p className="preserve-lines">{review.comment}</p>
              <time dateTime={review.createdAt}>{formatBookingTime(review.createdAt)}</time>
              {review.reply && (
                <p className="preserve-lines">Phản hồi của chủ sân: {review.reply}</p>
              )}
              {canReply && user && <ProviderReply review={review} userId={user.id} />}
            </article>
          ))}
          {query.data.reviews.pagination.totalPages > 1 && (
            <nav className="pagination" aria-label="Phân trang đánh giá sân">
              <Button
                variant="secondary"
                disabled={!query.data.reviews.pagination.hasPrevious || query.isFetching}
                onClick={() => setPage(page - 1)}
              >
                Trang trước
              </Button>
              <span>Trang {page + 1}</span>
              <Button
                variant="secondary"
                disabled={!query.data.reviews.pagination.hasNext || query.isFetching}
                onClick={() => setPage(page + 1)}
              >
                Trang sau
              </Button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}
function ProviderReply({ review, userId }: { review: Review; userId: string }) {
  const [text, setText] = useState(review.reply || '')
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const client = useQueryClient()
  const submitting = useRef(false)
  const reply = useMutation({
    mutationFn: () =>
      withCurrentUser(userId, () => reviewsApi.reply(review.id, review.version, text.trim())),
    retry: false,
    onSettled: async () => {
      if (session.getSnapshot().user?.id === userId)
        await client.invalidateQueries({ queryKey: ['court-reviews', review.courtId] })
    },
  })
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || !text.trim() || text.trim().length > 2000) return
    submitting.current = true
    setMessage('')
    try {
      await reply.mutateAsync()
      setOpen(false)
    } catch (error) {
      setMessage(
        error instanceof ApiError && error.code === 'REVIEW_CONFLICT'
          ? 'Đánh giá đã thay đổi. Kiểm tra nội dung mới nhất trước khi gửi lại.'
          : errorMessage(error),
      )
    } finally {
      submitting.current = false
    }
  }
  return !open ? (
    <Button variant="secondary" onClick={() => setOpen(true)}>
      {review.reply ? 'Sửa phản hồi' : 'Trả lời đánh giá'}
    </Button>
  ) : (
    <form className="workflow-stack" onSubmit={(event) => void submit(event)}>
      <label className="form-field">
        Phản hồi của chủ sân
        <textarea
          aria-label="Phản hồi của chủ sân"
          required
          maxLength={2000}
          value={text}
          disabled={reply.isPending}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <Button type="submit" busy={reply.isPending} disabled={!text.trim()}>
        Gửi phản hồi
      </Button>
      {message && <p role="alert">{message}</p>}
    </form>
  )
}
