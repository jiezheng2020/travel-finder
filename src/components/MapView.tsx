import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import type { Bounds } from '../places'
import type { Category, LatLng, Place } from '../types'
import { directionsUrl, tabelogUrl } from '../links'
import { distanceMeters, formatDistance } from '../geo'

const TOKYO: LatLng = { lat: 35.6812, lng: 139.7671 }

function pin(color: string, saved: boolean) {
  return L.divIcon({
    className: 'pin',
    html: `<span style="background:${color}"><i>${saved ? "♥" : ""}</i></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
    popupAnchor: [0, -24],
  })
}
const ICONS = {
  food: pin('#c2410c', false),
  foodSaved: pin('#c2410c', true),
  shopping: pin('#4f46e5', false),
  shoppingSaved: pin('#4f46e5', true),
}

/** Frames the pins when the map opens or the filter changes, not on every new result. */
function Fit({ points, focus, fitKey }: { points: LatLng[]; focus?: LatLng; fitKey: string }) {
  const map = useMap()
  const latest = useRef(points)
  latest.current = points
  useEffect(() => {
    const pts = latest.current
    if (focus) {
      map.setView([focus.lat, focus.lng], 17)
      return
    }
    if (pts.length === 0) return
    if (pts.length === 1) map.setView([pts[0].lat, pts[0].lng], 15)
    else map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng])), { padding: [30, 30], maxZoom: 16 })
  }, [map, focus, fitKey])
  return null
}

function SearchHere({ onSearch, loading }: { onSearch: (b: Bounds) => void; loading: boolean }) {
  const map = useMap()
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    // Keep taps on the button from panning or zooming the map underneath.
    if (ref.current) L.DomEvent.disableClickPropagation(ref.current)
  }, [])
  return (
    <button
      ref={ref}
      className="search-here"
      disabled={loading}
      onClick={() => {
        const b = map.getBounds()
        onSearch({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() })
      }}
    >
      {loading ? 'Searching…' : '🔍 Search this area'}
    </button>
  )
}

interface Props {
  places: Place[]
  savedIds: Set<string>
  me?: LatLng
  focus?: Place
  onToggleSave: (p: Place) => void
  onLocate: () => void
  loading: boolean
  onSearchArea: (b: Bounds, categories: Category[]) => void
  filter: 'all' | 'food' | 'shopping' | 'saved'
  setFilter: (f: Props['filter']) => void
}

export function MapView({
  places,
  savedIds,
  me,
  focus,
  onToggleSave,
  onLocate,
  loading,
  onSearchArea,
  filter,
  setFilter,
}: Props) {
  const shown = places.filter((p) =>
    filter === 'all' ? true : filter === 'saved' ? savedIds.has(p.id) : p.category === filter,
  )
  const points = [...shown.map((p) => p.location), ...(me ? [me] : [])]
  const start = focus?.location ?? me ?? TOKYO

  return (
    <div className="map-wrap">
      <div className="map-filters">
        {(['all', 'food', 'shopping', 'saved'] as const).map((f) => (
          <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'food' ? '🍜 Food' : f === 'shopping' ? '👕 Clothes' : '♥ Saved'}
          </button>
        ))}
        <button className="chip" onClick={onLocate}>
          📍 Me
        </button>
      </div>
      <MapContainer center={[start.lat, start.lng]} zoom={15} className="map" zoomControl={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Fit points={points} focus={focus?.location} fitKey={`${filter}|${me ? 'me' : ''}`} />
        <SearchHere
          loading={loading}
          onSearch={(b) => {
            if (filter === 'saved') setFilter('all') // new finds would be hidden otherwise
            onSearchArea(b, filter === 'food' || filter === 'shopping' ? [filter] : ['food', 'shopping'])
          }}
        />
        {me && (
          <CircleMarker
            center={[me.lat, me.lng]}
            radius={8}
            pathOptions={{ color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }}
          />
        )}
        {shown.map((p) => {
          const saved = savedIds.has(p.id)
          const icon = ICONS[`${p.category}${saved ? 'Saved' : ''}` as keyof typeof ICONS]
          return (
            <Marker key={p.id} position={[p.location.lat, p.location.lng]} icon={icon}>
              <Popup>
                <strong>{p.name}</strong>
                <div>
                  {p.rating !== undefined && <>★ {p.rating.toFixed(1)} · </>}
                  {me && formatDistance(distanceMeters(me, p.location))}
                </div>
                <div className="popup-actions">
                  {p.category === 'food' && (
                    <a href={tabelogUrl(p)} target="_blank" rel="noreferrer">
                      Tabelog
                    </a>
                  )}
                  <a href={directionsUrl(p)} target="_blank" rel="noreferrer">
                    Directions
                  </a>
                  <button onClick={() => onToggleSave(p)}>{saved ? '♥ Saved' : '♡ Save'}</button>
                </div>
              </Popup>
            </Marker>
          )
        })}
      </MapContainer>
    </div>
  )
}
