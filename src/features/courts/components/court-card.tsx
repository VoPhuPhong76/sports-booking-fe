import { useState, type ReactNode } from 'react'
import { ArrowRight, Clock3, MapPin, Wallet } from 'lucide-react'
import { Link } from 'react-router'
import { assetUrl } from '@/shared/utils/assets'
import { formatMoney } from '@/shared/utils/format'
import './court-discovery.css'
import type { Court } from '../types'
import { coverImageSources } from '../image-sources'

export function CourtCard({
  court,
  date,
  priority = false,
  children,
}: {
  court: Court
  date?: string
  priority?: boolean
  children?: ReactNode
}) {
  const [failedCover, setFailedCover] = useState<string>()
  const cover = court.coverImageUrl ? assetUrl(court.coverImageUrl) : undefined
  const sources = coverImageSources(court)
  const detailPath = '/courts/' + court.id + (date ? '?' + new URLSearchParams({ date }) : '')
  const details = date ? null : court.cardDetails
  return (
    <article className="court-card">
      <Link to={detailPath} className="court-media" aria-label={'Xem ' + court.name}>
        {cover && cover !== failedCover ? (
          <img
            src={cover}
            srcSet={sources?.srcSet}
            sizes="(max-width: 430px) calc(100vw - 32px), (max-width: 760px) 50vw, 400px"
            width={sources?.width}
            height={sources?.height}
            alt={court.name}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            onError={() => setFailedCover(cover)}
          />
        ) : (
          <div className="court-art" aria-hidden="true">
            <div className="court-lines">
              <span />
            </div>
          </div>
        )}
        <span className="sport-tag">{court.sportName}</span>
      </Link>
      <div className="court-card-body">
        <h2>
          <Link to={detailPath}>{court.name}</Link>
        </h2>
        <p className="location">
          <MapPin size={16} aria-hidden="true" />
          <span>
            {[
              children && court.ward ? court.ward : court.address,
              children ? null : court.ward,
              court.city,
            ]
              .filter(Boolean)
              .join(', ')}
          </span>
        </p>
        {children}
        {details && (
          <dl className="court-card-facts">
            <div>
              <dt>
                <Clock3 size={15} aria-hidden="true" /> Giờ theo lịch hôm nay
              </dt>
              <dd>
                {details.openingTime && details.closingTime
                  ? details.openingTime.slice(0, 5) + ' – ' + details.closingTime.slice(0, 5)
                  : 'Chưa có lịch'}
              </dd>
            </div>
            <div>
              <dt>
                <Wallet size={15} aria-hidden="true" /> Giá niêm yết
              </dt>
              <dd>
                {details.minPricePerHour == null
                  ? 'Chưa cập nhật'
                  : (details.minPricePerHour === details.maxPricePerHour ? '' : 'Từ ') +
                    formatMoney(details.minPricePerHour) +
                    '/giờ'}
              </dd>
            </div>
          </dl>
        )}
        {!children && court.amenities.length > 0 && (
          <ul className="court-perks" aria-label="Tiện ích">
            {court.amenities.slice(0, 2).map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        )}
        <div className="court-card-footer">
          <Link to={detailPath} aria-label={'Chi tiết ' + court.name}>
            Xem sân và lịch <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  )
}
