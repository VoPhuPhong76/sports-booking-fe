import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CourtCard } from '@/features/courts/components/court-card'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { formatMoney } from '@/shared/utils/format'
import { recommendCourts } from './api'
import './recommendations.css'

export function CourtRecommendations({
  city,
  sportId,
  sportCode,
}: {
  city: string
  sportId: string
  sportCode: string
}) {
  const { user } = useAuth()
  const customerId = user?.roles.includes('CUSTOMER') ? user.id : undefined
  const [schedule, setSchedule] = useState('')
  const [date, setDate] = useState('')
  const [validation, setValidation] = useState('')
  const params = new URLSearchParams(schedule)
  if (city) params.set('city', city)
  if (sportId) params.set('sportId', sportId)
  if (sportCode) params.set('sportCode', sportCode)
  const query = params.toString()
  const suggestions = useQuery({
    queryKey: ['court-recommendations', customerId, query],
    queryFn: ({ signal }) => recommendCourts(query, signal, customerId),
    retry: false,
  })

  usePageLoading(suggestions.isLoading)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new URLSearchParams()
    const data = new FormData(event.currentTarget)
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
    setSchedule(fields.toString())
  }

  return (
    <section
      className="content-panel recommendation-panel"
      aria-labelledby="recommendation-heading"
    >
      <h2 id="recommendation-heading">Sân gợi ý cho bạn</h2>
      <form className="recommendation-fields" onSubmit={submit}>
        <label>
          Ngày chơi
          <input
            name="date"
            type="date"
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
          <input name="maxPrice" type="number" min="0" max="9999999999999" disabled={!date} />
        </label>
        <Button type="submit" variant="secondary">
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
      {suggestions.data?.length === 0 && <p>Chưa có sân gợi ý phù hợp với lựa chọn của bạn.</p>}
      {Boolean(suggestions.data?.length) && (
        <div className="court-grid">
          {suggestions.data?.map(({ court, match, personalized }) => (
            <div key={court.id} className="recommendation-item">
              <CourtCard court={court} date={match?.date} />
              {personalized && <p className="muted">Phù hợp với sở thích của bạn</p>}
              {match && (
                <p className="muted">
                  {match.startTime.slice(0, 5)}–{match.endTime.slice(0, 5)} ·{' '}
                  {formatMoney(Number(match.totalPrice))}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
