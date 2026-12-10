import { lazy, Suspense, useState } from 'react'
import { ExternalLink, MapPin } from 'lucide-react'
import { Button } from '@/shared/components/button'
import type { Court, CourtLocation } from '../types'
import './court-discovery.css'

const CourtMap = lazy(() => import('./court-map'))

export function CourtLocationPanel({ court }: { court: Court }) {
  const [showMap, setShowMap] = useState(false)
  const address = [court.address, court.ward, court.city].filter(Boolean).join(', ')
  const coordinates = court.location
  const mapUrl = coordinates
    ? `https://www.openstreetmap.org/?mlat=${coordinates.latitude}&mlon=${coordinates.longitude}#map=16/${coordinates.latitude}/${coordinates.longitude}`
    : 'https://www.openstreetmap.org/search?' + new URLSearchParams({ query: address })
  return (
    <section className="content-panel court-location">
      <h2>Vị trí sân</h2>
      <p className="location">
        <MapPin size={17} aria-hidden="true" /> {address}
      </p>
      {!coordinates && (
        <p className="muted">Chủ sân chưa ghim vị trí. Bạn có thể tra cứu theo địa chỉ.</p>
      )}
      <div className="identity-actions">
        {coordinates && !showMap && (
          <Button variant="secondary" onClick={() => setShowMap(true)}>
            Xem bản đồ
          </Button>
        )}
        <a href={mapUrl} target="_blank" rel="noreferrer" className="button button-ghost">
          {coordinates ? 'Mở OpenStreetMap' : 'Tìm địa chỉ trên OpenStreetMap'}{' '}
          <ExternalLink size={16} aria-hidden="true" />
        </a>
      </div>
      {coordinates && showMap && (
        <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}>
          <CourtMap location={coordinates} city={court.city} />
        </Suspense>
      )}
    </section>
  )
}

export function CourtLocationEditor({
  location,
  city,
  disabled,
  onChange,
}: {
  location: CourtLocation | null
  city: string
  disabled: boolean
  onChange: (value: CourtLocation | null) => void
}) {
  const [showMap, setShowMap] = useState(false)
  return (
    <div className="court-location">
      <strong>Vị trí bản đồ</strong>
      {location && (
        <p className="muted">
          {location.latitude}, {location.longitude}
        </p>
      )}
      <div className="identity-actions">
        <Button variant="secondary" disabled={disabled} onClick={() => setShowMap(!showMap)}>
          {showMap ? 'Đóng bản đồ' : location ? 'Đổi vị trí ghim' : 'Ghim vị trí trên bản đồ'}
        </Button>
        {location && (
          <Button variant="ghost" disabled={disabled} onClick={() => onChange(null)}>
            Gỡ vị trí
          </Button>
        )}
      </div>
      {showMap && (
        <fieldset disabled={disabled} className="court-map-editor">
          <p className="muted">Chọn đúng vị trí sân trên bản đồ rồi lưu thay đổi.</p>
          <Suspense fallback={<p role="status">Đang tải bản đồ…</p>}>
            <CourtMap
              location={location}
              city={city}
              onPick={(point) => {
                if (!disabled) onChange(point)
              }}
            />
          </Suspense>
        </fieldset>
      )}
    </div>
  )
}
