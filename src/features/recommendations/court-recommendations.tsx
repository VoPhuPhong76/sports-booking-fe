import { useRef, useState, type FormEvent } from 'react'
import { Star, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { CourtCard } from '@/features/courts/components/court-card'
import { bookingDate } from '@/features/courts/schedule'
import { useNow } from '@/shared/hooks/use-now'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { SectionLoadingState } from '@/shared/components/page-state'
import { formatMoney } from '@/shared/utils/format'
import { recommendCourts } from './api'
import './recommendations.css'

export function CourtRecommendations({
  keyword,
  city,
  sportId,
  sportCode,
}: {
  keyword: string
  city: string
  sportId: string
  sportCode: string
}) {
  const { user } = useAuth()
  const customerId = user?.roles.includes('CUSTOMER') ? user.id : undefined
  const [schedule, setSchedule] = useState('')
  const [date, setDate] = useState('')
  const [validation, setValidation] = useState('')
  const form = useRef<HTMLFormElement>(null)
  const cards = useRef<HTMLDivElement>(null)
  const today = bookingDate(useNow(30_000))
  const params = new URLSearchParams(schedule)
  if (keyword) params.set('keyword', keyword)
  if (city) params.set('city', city)
  if (sportId) params.set('sportId', sportId)
  if (sportCode) params.set('sportCode', sportCode)
  const query = params.toString()
  const suggestions = useQuery({
    queryKey: ['court-recommendations', customerId, query],
    queryFn: ({ signal }) => recommendCourts(query, signal, customerId),
    retry: false,
  })

  function resetSchedule() {
    form.current?.reset()
    setDate('')
    setSchedule('')
    setValidation('')
  }

  function scrollCards(direction: number) {
    const row = cards.current
    if (row?.firstElementChild)
      row.scrollBy({ left: direction * (row.firstElementChild.clientWidth + 18) })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new URLSearchParams()
    const data = new FormData(event.currentTarget)
    const budget = String(data.get('maxPrice') || '').trim()
    if (!budget) data.delete('maxPrice')
    else {
      const digits = budget.replaceAll('.', '')
      if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(budget) || digits.length > 13) {
        setValidation('Nhập tổng giá bằng đồng, ví dụ 300.000.')
        return
      }
      data.set('maxPrice', digits)
    }
    const start = String(data.get('startTime') || '')
    const end = String(data.get('endTime') || '')
    if ((start || end) && (!start || !end || start >= end)) {
      setValidation('Chọn giờ bắt đầu và giờ kết thúc sau giờ bắt đầu.')
      return
    }
    for (const [key, value] of data) {
      if (typeof value === 'string' && value) fields.set(key, value)
    }
    setValidation('')
    const nextSchedule = fields.toString()
    if (nextSchedule === schedule) {
      void suggestions.refetch()
    } else {
      setSchedule(nextSchedule)
    }
  }

  return (
    <section
      className="content-panel recommendation-panel"
      aria-labelledby="recommendation-heading"
    >
      <div className="suggestion-heading">
        <div>
          <h2 id="recommendation-heading">Sân gợi ý cho bạn</h2>
          <p className="muted">
            {schedule
              ? 'Giá dưới đây là tổng tiền cho khung giờ hiển thị.'
              : 'Chọn ngày để xem giờ còn trống và tổng tiền cho buổi chơi.'}
          </p>
        </div>
        {(date || schedule) && (
          <Button variant="ghost" onClick={resetSchedule}>
            Xóa lịch đã chọn
          </Button>
        )}
      </div>
      <form ref={form} className="recommendation-fields" onSubmit={submit}>
        <label>
          Ngày chơi
          <input
            name="date"
            type="date"
            min={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <label>
          Từ giờ
          <input name="startTime" type="time" disabled={!date} />
        </label>
        <label>
          Đến giờ
          <input name="endTime" type="time" disabled={!date} />
        </label>
        <label>
          Tổng giá tối đa (đ)
          <input name="maxPrice" inputMode="numeric" placeholder="Ví dụ 300.000" disabled={!date} />
        </label>
        <Button
          type="submit"
          disabled={!date && !schedule}
          busy={suggestions.isFetching && !!schedule}
        >
          <CalendarDays size={17} aria-hidden="true" />
          Cập nhật gợi ý
        </Button>
      </form>
      {validation && <p role="alert">{validation}</p>}
      {suggestions.isPending && <SectionLoadingState label="Đang tải sân gợi ý…" />}
      {suggestions.isError && (
        <div>
          <p>Chưa tải được sân gợi ý.</p>
          <Button variant="secondary" onClick={() => void suggestions.refetch()}>
            Tải lại gợi ý
          </Button>
        </div>
      )}
      {suggestions.data?.length === 0 && (
        <p role="status">
          {schedule
            ? 'Chưa có sân phù hợp. Thử đổi giờ, tăng ngân sách hoặc xóa lịch đã chọn.'
            : 'Chưa có sân gợi ý. Thử bớt từ khóa hoặc mở rộng khu vực tìm kiếm.'}
        </p>
      )}
      {Boolean(suggestions.data?.length) && (
        <div className="court-grid suggestion-cards" key={query} ref={cards}>
          {suggestions.data?.map(({ court, match, personalized, averageStars, reviewCount }) => (
            <CourtCard key={court.id} court={court} date={match?.date}>
              <div className="suggestion-signals">
                {averageStars != null && !!reviewCount && (
                  <span>
                    <Star size={14} fill="currentColor" aria-label="Điểm" />
                    {averageStars.toFixed(1)} · {reviewCount} đánh giá
                  </span>
                )}
                {personalized && <span>Theo môn hoặc khu vực bạn từng quan tâm</span>}
                {match && params.has('maxPrice') && <span>Trong ngân sách</span>}
              </div>
              {match && (
                <div className="suggestion-slot">
                  <span>
                    {match.date.split('-').reverse().join('/')} · {match.startTime.slice(0, 5)}–
                    {match.endTime.slice(0, 5)}
                  </span>
                  <strong>{formatMoney(Number(match.totalPrice))}</strong>
                </div>
              )}
            </CourtCard>
          ))}
        </div>
      )}
      {(suggestions.data?.length ?? 0) > 1 && (
        <div className="suggestion-nav">
          <Button variant="secondary" aria-label="Sân trước" onClick={() => scrollCards(-1)}>
            <ChevronLeft size={18} />
          </Button>
          <Button variant="secondary" aria-label="Sân tiếp theo" onClick={() => scrollCards(1)}>
            <ChevronRight size={18} />
          </Button>
        </div>
      )}
    </section>
  )
}
