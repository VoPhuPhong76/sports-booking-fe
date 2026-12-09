import { useEffect, useEffectEvent, useRef } from 'react'
import { circleMarker, map as createMap, tileLayer, type Map } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { CourtLocation } from '../types'
import './court-discovery.css'

const tiles = import.meta.env.VITE_OSM_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const attribution =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

export default function CourtMap({
  location,
  city,
  onPick,
}: {
  location?: CourtLocation | null
  city: string
  onPick?: (location: CourtLocation) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<Map>(null)
  const pointRef = useRef<ReturnType<typeof circleMarker>>(null)
  const editable = Boolean(onPick)
  const selectPoint = useEffectEvent((latitude: number, longitude: number) => {
    onPick?.({ latitude: Number(latitude.toFixed(6)), longitude: Number(longitude.toFixed(6)) })
  })
  const initialView = useEffectEvent(() => {
    if (location) return { center: location, zoom: 16 }
    const normalized = city
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}|[.\s]/gu, '')
    if (normalized.includes('hanoi'))
      return { center: { latitude: 21.0285, longitude: 105.8542 }, zoom: 12 }
    if (/hcm|hochiminh|saigon/.test(normalized))
      return { center: { latitude: 10.7769, longitude: 106.7009 }, zoom: 12 }
    return { center: { latitude: 16.05, longitude: 108.2 }, zoom: 5 }
  })

  useEffect(() => {
    if (!container.current) return
    const { center, zoom } = initialView()
    const map = createMap(container.current, {
      scrollWheelZoom: false,
      maxBounds: [
        [-85, -180],
        [85, 180],
      ],
    }).setView([center.latitude, center.longitude], zoom)
    mapRef.current = map
    tileLayer(tiles, { maxZoom: 19, noWrap: true, attribution }).addTo(map)
    if (editable) {
      map.on('click', ({ latlng }) => {
        const point = latlng.wrap()
        selectPoint(point.lat, point.lng)
      })
    }
    return () => {
      map.remove()
      mapRef.current = null
      pointRef.current = null
    }
  }, [editable, city])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    pointRef.current?.remove()
    if (!location) return
    pointRef.current = circleMarker([location.latitude, location.longitude], {
      radius: 9,
      color: '#fff',
      weight: 3,
      fillColor: '#164d3e',
      fillOpacity: 1,
      interactive: false,
    }).addTo(map)
    if (!editable) map.setView([location.latitude, location.longitude], 16)
  }, [location, editable, city])

  return (
    <>
      <div ref={container} className="court-map" role="region" aria-label="Bản đồ OpenStreetMap" />
      {onPick && (
        <button
          className="button button-secondary"
          type="button"
          onClick={() => {
            const center = mapRef.current?.getCenter().wrap()
            if (center)
              onPick({
                latitude: Number(center.lat.toFixed(6)),
                longitude: Number(center.lng.toFixed(6)),
              })
          }}
        >
          Ghim tại tâm bản đồ
        </button>
      )}
    </>
  )
}
