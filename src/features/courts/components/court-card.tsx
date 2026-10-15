import { ArrowUpRight, MapPin } from 'lucide-react'
import { Link } from 'react-router'
import { assetUrl } from '@/shared/utils/assets'
import type { Court } from '../types'

export function CourtCard({ court }: { court: Court }) {
  return (
    <article className="court-card">
      <Link to={'/courts/' + court.id} className="court-media" aria-label={'Xem ' + court.name}>
        {court.coverImageUrl ? (
          <img src={assetUrl(court.coverImageUrl)} alt={court.name} loading="lazy" />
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
          <Link to={'/courts/' + court.id}>{court.name}</Link>
        </h2>
        <p className="location">
          <MapPin size={15} aria-hidden="true" />
          {court.city}
        </p>
        <p className="court-address">{court.address}</p>
        <div className="court-card-footer">
          <span>
            {court.amenities.length ? court.amenities.slice(0, 2).join(' · ') : court.sportName}
          </span>
          <Link to={'/courts/' + court.id} aria-label={'Chi tiết ' + court.name}>
            <ArrowUpRight size={20} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  )
}
