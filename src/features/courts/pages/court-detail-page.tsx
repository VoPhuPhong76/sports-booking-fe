import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { recordCourtView } from '@/features/recommendations/api'
import { Link, useParams } from 'react-router'
import { ArrowLeft, MapPin, Check, ListChecks } from 'lucide-react'
import { useCourt } from '../queries'
import { CourtBookingPanel } from '../components/court-booking-panel'
import { CourtLocationPanel } from '../components/court-location'
import { imageSources } from '../image-sources'
import { ErrorState, SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { CourtReviews } from '@/features/reviews/court-reviews'

export function Component() {
  const { id = '' } = useParams()
  const court = useCourt(id)
  usePageLoading(court.isLoading)
  const courtId = court.data?.id
  const { user } = useAuth()
  const customerId = user?.roles.includes('CUSTOMER') ? user.id : undefined
  const client = useQueryClient()
  useEffect(() => {
    if (!courtId || !customerId) return
    const controller = new AbortController()
    void recordCourtView(courtId, customerId, controller.signal)
      .then(() => client.invalidateQueries({ queryKey: ['court-recommendations', customerId] }))
      .catch(() => {})
    return () => controller.abort()
  }, [courtId, customerId, client])
  if (court.isPending) return <SectionLoadingState label="Đang tải thông tin sân…" />
  if (court.isError)
    return (
      <div className="container page-container">
        <ErrorState
          error={court.error}
          onRetry={() => {
            void court.refetch()
          }}
        />
      </div>
    )
  if (!court.data) return null
  const data = court.data

  return (
    <article className="container page-container detail-page">
      <Link to="/courts" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" />
        Danh sách sân
      </Link>
      <div className="detail-heading">
        <span className="eyebrow">{data.sportName}</span>
        <h1>{data.name}</h1>
        <p className="location">
          <MapPin size={17} aria-hidden="true" />
          {[data.address, data.ward, data.city].filter(Boolean).join(', ')}
        </p>
      </div>
      {data.images.length > 0 && (
        <div className="detail-gallery">
          {[...data.images]
            .sort((a, b) => Number(b.cover) - Number(a.cover))
            .map((image, index) => (
              <img
                key={image.id}
                {...imageSources(image, 'detail')}
                sizes="(max-width: 430px) calc(100vw - 32px), (max-width: 760px) 50vw, 400px"
                alt={image.cover ? 'Ảnh đại diện ' + data.name : 'Không gian ' + data.name}
                loading={index === 0 ? 'eager' : 'lazy'}
                fetchPriority={index === 0 ? 'high' : 'auto'}
                decoding="async"
              />
            ))}
        </div>
      )}
      <CourtBookingPanel courtId={data.id} />
      <CourtLocationPanel key={'location-' + data.id} court={data} />
      <CourtReviews key={data.id} courtId={data.id} ownerId={data.ownerId} />
      <div className="detail-columns">
        <section className="content-panel">
          <h2>Về sân</h2>
          <p className="preserve-lines">{data.description || 'Chủ sân chưa cập nhật mô tả.'}</p>
          <h2>Tiện ích</h2>
          {data.amenities.length ? (
            <ul className="amenities-list">
              {data.amenities.map((item) => (
                <li key={item}>
                  <Check size={17} aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Chưa cập nhật tiện ích.</p>
          )}
        </section>
        <section className="content-panel">
          <ListChecks size={23} aria-hidden="true" />
          <h2>Nội quy sân</h2>
          <p className="preserve-lines">{data.rules || 'Chủ sân chưa cập nhật nội quy.'}</p>
        </section>
      </div>
    </article>
  )
}
