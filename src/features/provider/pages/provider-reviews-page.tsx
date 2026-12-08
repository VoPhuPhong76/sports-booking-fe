import { useMemo, useState, type FormEvent } from 'react'
import { Star } from 'lucide-react'
import { formatBookingTime } from '@/features/bookings/presentation'
import type { Review } from '@/features/reviews/api'
import { ApiError, errorMessage } from '@/shared/api/errors'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
  SkeletonGroup,
  RecordPagination,
  Select,
  Tab,
  TabList,
  Tabs,
  Textarea,
  toast,
} from '@/shared/components'
import { useFilterParams } from '@/shared/hooks/use-filter-params'
import { useInitialLoading } from '@/shared/hooks/use-initial-loading'
import { readPage } from '@/shared/utils/format'
import { useCourtReviews, useOwnedCourts, useReplyCourtReview } from '../queries'

function ReviewReplyEditor({ review }: { review: Review }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(review.reply ?? '')
  const [error, setError] = useState('')
  const replyMutation = useReplyCourtReview(review.courtId)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = text.trim()
    if (!trimmed || trimmed.length > 2000) {
      setError('Nội dung phản hồi cần từ 1 đến 2000 ký tự.')
      return
    }
    setError('')
    try {
      await replyMutation.mutateAsync({
        id: review.id,
        version: review.version,
        text: trimmed,
      })
      toast.success('Đã lưu phản hồi đánh giá')
      setOpen(false)
    } catch (caught) {
      setError(
        caught instanceof ApiError && caught.code === 'REVIEW_CONFLICT'
          ? 'Đánh giá vừa được cập nhật. Hệ thống đã tải lại dữ liệu mới nhất, vui lòng thử lại.'
          : errorMessage(caught),
      )
    }
  }

  return (
    <div>
      {!open ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setText(review.reply ?? '')
            setError('')
            setOpen(true)
          }}
        >
          {review.reply ? 'Sửa phản hồi' : 'Trả lời đánh giá'}
        </Button>
      ) : (
        <form className="provider-stack" onSubmit={(event) => void handleSubmit(event)}>
          <Textarea
            label="Phản hồi của chủ sân"
            maxLength={2000}
            showCount
            required
            value={text}
            disabled={replyMutation.isPending}
            error={error}
            onChange={(event) => setText(event.target.value)}
          />
          <div className="provider-list-actions">
            <Button type="submit" size="sm" busy={replyMutation.isPending} disabled={!text.trim()}>
              Gửi phản hồi
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={replyMutation.isPending}
              onClick={() => setOpen(false)}
            >
              Hủy
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

export function Component() {
  const [params, setParams] = useFilterParams()
  const page = readPage(params.get('page'))
  const [replyFilter, setReplyFilter] = useState<'all' | 'unreplied' | 'replied'>('all')

  const courts = useOwnedCourts(0)
  const courtList = courts.data?.items ?? []
  const requestedCourtId = params.get('courtId') ?? ''
  const selectedCourt =
    courtList.find((item) => item.id === requestedCourtId) ?? courtList[0] ?? null

  const reviews = useCourtReviews(selectedCourt?.id ?? '', page)
  const initialLoading = useInitialLoading(
    courts.isPending || Boolean(selectedCourt && reviews.isPending),
  )

  const filteredReviews = useMemo(() => {
    const items = reviews.data?.reviews.items ?? []
    if (replyFilter === 'unreplied') return items.filter((item) => !item.reply)
    if (replyFilter === 'replied') return items.filter((item) => Boolean(item.reply))
    return items
  }, [reviews.data, replyFilter])

  if (initialLoading) return <LoadingState fullPage label="Đang tải đánh giá sân…" />

  return (
    <section className="provider-stack" aria-label="Đánh giá và phản hồi">
      <div className="provider-header">
        <div className="page-heading">
          <p className="eyebrow">CHĂM SÓC KHÁCH HÀNG</p>
          <h1>Đánh giá & Phản hồi</h1>
          <p className="muted">
            Xem phản hồi từ người chơi và trả lời trực tiếp để nâng cao uy tín sân.
          </p>
        </div>
      </div>

      {courts.isPending && <SkeletonGroup label="Đang tải danh sách sân…" />}
      {courts.isError && <ErrorState error={courts.error} onRetry={() => void courts.refetch()} />}
      {courts.isSuccess && courtList.length === 0 && (
        <EmptyState
          title="Chưa có sân để xem đánh giá"
          description="Tạo và công bố sân để nhận đánh giá từ khách đã hoàn tất buổi chơi."
        />
      )}

      {courtList.length > 0 && selectedCourt && (
        <>
          <Card>
            <CardContent>
              <div className="provider-review-summary">
                <div style={{ flex: '1 1 260px' }}>
                  <Select
                    label="Chọn sân"
                    value={selectedCourt.id}
                    onValueChange={(nextCourtId) => setParams({ courtId: nextCourtId })}
                    options={courtList.map((court) => ({
                      value: court.id,
                      label: `${court.name} (${court.sportName})`,
                    }))}
                  />
                </div>
                {reviews.data && (
                  <div className="provider-rating-score" aria-label="Điểm đánh giá trung bình">
                    <Star size={24} fill="currentColor" aria-hidden="true" />
                    <span>
                      {reviews.data.averageStars !== null
                        ? `${reviews.data.averageStars.toFixed(1)} / 5`
                        : 'Chưa có điểm'}
                    </span>
                    <Badge variant="secondary" size="sm">
                      {reviews.data.reviews.pagination.totalElements} đánh giá
                    </Badge>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Tabs
            value={replyFilter}
            onValueChange={(next) => setReplyFilter(next as 'all' | 'unreplied' | 'replied')}
            variant="primary"
          >
            <TabList label="Lọc đánh giá theo trạng thái phản hồi">
              <Tab value="all">Tất cả</Tab>
              <Tab value="unreplied">Chưa phản hồi</Tab>
              <Tab value="replied">Đã phản hồi</Tab>
            </TabList>
          </Tabs>

          {reviews.isPending ? (
            <SkeletonGroup label="Đang tải đánh giá…" />
          ) : reviews.isError ? (
            <ErrorState error={reviews.error} onRetry={() => void reviews.refetch()} />
          ) : filteredReviews.length === 0 ? (
            <EmptyState
              title="Chưa có đánh giá phù hợp"
              description="Các đánh giá từ khách đã hoàn tất lượt chơi tại sân này sẽ hiển thị tại đây."
            />
          ) : (
            <div className="provider-stack">
              {filteredReviews.map((review) => (
                <Card key={review.id}>
                  <CardHeader>
                    <div className="provider-review-meta">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Badge variant="warning" size="sm">
                          {review.stars}/5 sao
                        </Badge>
                        <CardTitle style={{ fontSize: '0.96rem' }}>{selectedCourt.name}</CardTitle>
                      </div>
                      <CardDescription>
                        <time dateTime={review.createdAt}>
                          {formatBookingTime(review.createdAt)}
                        </time>
                      </CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="provider-review-card">
                    <p className="preserve-lines">{review.comment}</p>
                    {review.reply && (
                      <div className="provider-reply-box">
                        <strong style={{ fontSize: '0.82rem', color: 'var(--green)' }}>
                          Phản hồi của bạn
                        </strong>
                        <p className="preserve-lines" style={{ fontSize: '0.88rem' }}>
                          {review.reply}
                        </p>
                      </div>
                    )}
                    <ReviewReplyEditor review={review} />
                  </CardContent>
                </Card>
              ))}
              <RecordPagination
                pagination={reviews.data.reviews.pagination}
                page={page}
                disabled={reviews.isFetching}
                onChange={(nextPage) =>
                  setParams({
                    courtId: selectedCourt.id,
                    ...(nextPage > 0 ? { page: String(nextPage) } : {}),
                  })
                }
                label="Phân trang đánh giá"
              />
            </div>
          )}
        </>
      )}
    </section>
  )
}
