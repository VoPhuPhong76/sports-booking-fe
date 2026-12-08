import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { apiRequest } from '@/shared/api/client'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { SectionLoadingState, ErrorState, EmptyState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'

const itemSchema = z.object({
  review: z.object({
    id: z.uuid(),
    courtId: z.uuid(),
    stars: z.number(),
    comment: z.string(),
    reply: z.string().nullish(),
    version: z.number(),
  }),
  hidden: z.boolean(),
  reason: z.string().nullish(),
})
const pageSchema = z.object({
  items: z.array(itemSchema),
  pagination: z.object({ hasNext: z.boolean(), hasPrevious: z.boolean() }),
})

function ReviewRow({ item }: { item: z.infer<typeof itemSchema> }) {
  const [reason, setReason] = useState('')
  const [open, setOpen] = useState(false)
  const { user } = useAuth()
  const client = useQueryClient()
  const { review, hidden } = item
  const change = useMutation({
    mutationFn: () =>
      apiRequest('/admin/reviews/' + review.id + '/visibility', {
        method: 'PUT',
        json: { version: review.version, hidden: !hidden, reason: reason.trim() },
      }),
    onSuccess: () => {
      setReason('')
      setOpen(false)
    },
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['reviews', 'admin', user?.id] }),
        client.invalidateQueries({ queryKey: ['court-reviews', review.courtId] }),
      ]),
  })
  return (
    <article className="content-panel identity-stack">
      <h2>
        {review.stars}/5 sao · {hidden ? 'Đã ẩn' : 'Công khai'}
      </h2>
      <p>{review.comment}</p>
      {review.reply && <p>Phản hồi của chủ sân · {review.reply}</p>}
      {item.reason && <p>Lý do kiểm duyệt gần nhất · {item.reason}</p>}
      {open ? (
        <form
          className="identity-stack"
          onSubmit={(event) => {
            event.preventDefault()
            if (reason.trim()) change.mutate()
          }}
        >
          <label className="form-field">
            Lý do {hidden ? 'hiện' : 'ẩn'} đánh giá
            <textarea
              required
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className="identity-actions">
            <Button type="submit" disabled={!reason.trim() || change.isPending}>
              Xác nhận
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={change.isPending}
              onClick={() => setOpen(false)}
            >
              Hủy
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {hidden ? 'Hiện đánh giá' : 'Ẩn đánh giá'}
          </Button>
        </div>
      )}
      {change.isError && <ErrorState title="Chưa cập nhật đánh giá" error={change.error} />}
    </article>
  )
}
export function Component() {
  const [page, setPage] = useState(0)
  const { user } = useAuth()
  const query = useQuery({
    queryKey: ['reviews', 'admin', user?.id, page],
    queryFn: async ({ signal }) =>
      pageSchema.parse(await apiRequest('/admin/reviews?page=' + page, { signal })),
  })
  usePageLoading(query.isLoading)
  return (
    <section className="identity-stack">
      <h1>Đánh giá sân</h1>
      {query.isPending && <SectionLoadingState label="Đang tải đánh giá…" />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && (
        <>
          {query.data.items.length ? (
            query.data.items.map((item) => (
              <ReviewRow key={item.review.id + '-' + item.review.version} item={item} />
            ))
          ) : (
            <EmptyState
              title="Chưa có đánh giá"
              description="Đánh giá của khách sẽ xuất hiện sau khi họ hoàn tất lượt đặt sân."
            />
          )}
          <nav className="pagination" aria-label="Phân trang đánh giá">
            <Button
              variant="secondary"
              disabled={!query.data.pagination.hasPrevious}
              onClick={() => setPage(page - 1)}
            >
              Trang trước
            </Button>
            <span>Trang {page + 1}</span>
            <Button
              variant="secondary"
              disabled={!query.data.pagination.hasNext}
              onClick={() => setPage(page + 1)}
            >
              Trang sau
            </Button>
          </nav>
        </>
      )}
    </section>
  )
}
