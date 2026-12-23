/// <reference types="leaflet.markercluster" />
import { OpenStatus } from './OpenStatus'
import { isOpen, type OpenWhen } from '../hours'
import { OpenFilter } from './OpenFilter'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import '../leafletGlobal'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import type { Bounds } from '../places'
import { useStored } from '../storage'
import { CATEGORIES, type Category, type LatLng, type Place } from '../types'
import { AREAS, CITIES } from '../areas'
import { Icon } from './Icon'
import { Photo } from './Photo'
import { distanceMeters, formatDistance } from '../geo'
import { tabelogUrl } from '../links'
import { Directions } from './Directions'
import { Reviews } from './Reviews'
import { Share } from './Share'
import { PlanButton } from './Plan'
import { NoteButton } from './Notes'
import { Loader } from './Logo'

const TOKYO: LatLng = { lat: 35.6812, lng: 139.7671 }

/* ---------- Map styles ---------- */

/**
 * OpenFreeMap styles are free, need no key, and are drawn on the device, so
 * their labels can be switched to English. "local" is the classic
 * OpenStreetMap map with labels in the local language.
 */
const STYLES = [
  { id: 'liberty', label: 'Streets' },
  { id: 'bright', label: 'Bright' },
  { id: 'positron', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'local', label: 'Local labels (日本語)' },
] as const
type StyleId = (typeof STYLES)[number]['id']

const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
const OFM_ATTR = `<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> ${OSM_ATTR}`

/** Prefer English names, then romanised ones, then whatever the place is called locally. */
const ENGLISH_LABEL = ['coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']]

interface StyleJson {
  layers: { type: string; layout?: Record<string, unknown> }[]
}

function withEnglishLabels(style: StyleJson): StyleJson {
  for (const layer of style.layers) {
    const field = layer.layout?.['text-field']
    // Leave road numbers and the like alone; only rewrite name labels.
    if (layer.type === 'symbol' && field && JSON.stringify(field).includes('name')) {
      layer.layout!['text-field'] = ENGLISH_LABEL
    }
  }
  return style
}

function VectorBase({ styleId, onFail }: { styleId: string; onFail: () => void }) {
  const map = useMap()
  const fail = useRef(onFail)
  fail.current = onFail
  useEffect(() => {
    let layer: L.Layer | undefined
    let cancelled = false
    ;(async () => {
      try {
        const [style] = await Promise.all([
          fetch(`https://tiles.openfreemap.org/styles/${styleId}`).then((r) => {
            if (!r.ok) throw new Error('style')
            return r.json() as Promise<StyleJson>
          }),
          import('maplibre-gl/dist/maplibre-gl.css'),
          import('@maplibre/maplibre-gl-leaflet'),
        ])
        if (cancelled) return
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        layer = (L as any).maplibreGL({ style: withEnglishLabels(style), attribution: OFM_ATTR }) as L.Layer
        layer.addTo(map)
      } catch {
        if (!cancelled) fail.current() // no WebGL or offline: fall back to the classic map
      }
    })()
    return () => {
      cancelled = true
      if (layer) map.removeLayer(layer)
    }
  }, [map, styleId])
  return null
}

/* ---------- Pins and clusters ---------- */

const HEART =
  '<svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg>'

/** A small label showing the rating; saved places get a heart. */
function pin(category: Category, saved: boolean, selected: boolean, seen: boolean, rating?: number) {
  const label = rating !== undefined ? rating.toFixed(1) : saved ? '' : '·'
  return L.divIcon({
    className: `pin ${category} ${saved ? 'saved' : seen ? 'seen' : ''} ${selected ? 'selected' : ''}`,
    html: `<span>${saved ? HEART : ''}${label}</span>`,
    iconSize: [44, 26],
    iconAnchor: [22, 13],
  })
}

function Pins({
  places,
  savedIds,
  seenIds,
  selectedId,
  onSelect,
}: {
  places: Place[]
  savedIds: Set<string>
  seenIds: Set<string>
  selectedId?: string
  onSelect: (p: Place) => void
}) {
  const map = useMap()
  const select = useRef(onSelect)
  select.current = onSelect
  const group = useMemo(
    () =>
      L.markerClusterGroup({
        showCoverageOnHover: false,
        maxClusterRadius: 44,
        disableClusteringAtZoom: 17,
        spiderfyOnMaxZoom: true,
        iconCreateFunction: (c) => {
          const n = c.getChildCount()
          const size = n < 10 ? 34 : n < 50 ? 40 : 46
          return L.divIcon({
            className: 'cluster',
            html: `<span>${n}</span>`,
            iconSize: [size, size],
          })
        },
      }),
    [],
  )
  useEffect(() => {
    group.addTo(map)
    return () => {
      map.removeLayer(group)
    }
  }, [map, group])

  useEffect(() => {
    group.clearLayers()
    group.addLayers(
      places.map((p) =>
        L.marker([p.location.lat, p.location.lng], {
          icon: pin(p.category, savedIds.has(p.id), p.id === selectedId, seenIds.has(p.id), p.rating),
          zIndexOffset: p.id === selectedId ? 500 : 0,
          title: p.name,
        }).on('click', () => select.current(p)),
      ),
    )
  }, [group, places, savedIds, seenIds, selectedId])
  return null
}

/* ---------- Framing ---------- */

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

/* ---------- Follow me ---------- */

type OrientationEvt = DeviceOrientationEvent & { webkitCompassHeading?: number }

/** Compass heading in degrees clockwise from north, when the device offers one. */
function useHeading(active: boolean) {
  const [heading, setHeading] = useState<number>()
  useEffect(() => {
    if (!active) return
    const on = (e: Event) => {
      const o = e as OrientationEvt
      let h: number | undefined
      if (typeof o.webkitCompassHeading === 'number') h = o.webkitCompassHeading
      else if (o.absolute && typeof o.alpha === 'number') h = 360 - o.alpha
      if (h !== undefined) setHeading(Math.round(h / 5) * 5)
    }
    window.addEventListener('deviceorientationabsolute', on)
    window.addEventListener('deviceorientation', on)
    return () => {
      window.removeEventListener('deviceorientationabsolute', on)
      window.removeEventListener('deviceorientation', on)
    }
  }, [active])
  return active ? heading : undefined
}

function meIcon(heading?: number) {
  const cone =
    heading === undefined ? '' : `<span class="me-cone" style="transform:rotate(${heading}deg)"></span>`
  return L.divIcon({ className: 'me', html: `${cone}<span class="me-dot"></span>`, iconSize: [22, 22], iconAnchor: [11, 11] })
}

function FollowControl({
  following,
  setFollowing,
  me,
}: {
  following: boolean
  setFollowing: (b: boolean) => void
  me?: LatLng
}) {
  const map = useMap()
  // Dragging the map means "let me look around": stop recentring.
  useMapEvents({ dragstart: () => setFollowing(false) })
  useEffect(() => {
    if (following && me) map.setView([me.lat, me.lng], Math.max(map.getZoom(), 16), { animate: true })
  }, [map, following, me])
  return null
}

/* ---------- Floating buttons ---------- */

/** Keeps taps on an overlay from panning or zooming the map underneath. */
function useNoMapClicks<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (ref.current) {
      L.DomEvent.disableClickPropagation(ref.current)
      L.DomEvent.disableScrollPropagation(ref.current)
    }
  }, [])
  return ref
}

/** A box drawn over the map whose taps don't reach the map. */
function Overlay({ className, children }: { className: string; children: ReactNode }) {
  const ref = useNoMapClicks<HTMLDivElement>()
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}

function SearchHere({ onSearch, loading, raised }: { onSearch: (b: Bounds) => void; loading: boolean; raised: boolean }) {
  const map = useMap()
  const ref = useNoMapClicks<HTMLButtonElement>()
  return (
    <button
      ref={ref}
      className={`search-here ${raised ? 'raised' : ''}`}
      disabled={loading}
      onClick={() => {
        const b = map.getBounds()
        onSearch({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() })
      }}
    >
      {loading ? 'Searching…' : 'Search this area'}
    </button>
  )
}

/** Button that opens a list of the trip's neighbourhoods and moves the map to the one picked. */
function JumpTo({ open, setOpen, onJump }: { open: boolean; setOpen: (b: boolean) => void; onJump: () => void }) {
  const map = useMap()
  const [city, setCity] = useState<string>(() => {
    const c = map.getCenter()
    let best = AREAS[0]
    for (const a of AREAS) {
      if (Math.hypot(a.center.lat - c.lat, a.center.lng - c.lng) < Math.hypot(best.center.lat - c.lat, best.center.lng - c.lng)) best = a
    }
    return best.city
  })
  return (
    <Overlay className="map-jump">
      <button className="jump-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon name="pin" size={16} />
        Go to area
      </button>
      {open && (
        <div className="jump-panel">
          <div className="city-tabs">
            {CITIES.map((c) => (
              <button key={c} className={city === c ? 'on' : ''} onClick={() => setCity(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="chips wrap">
            {AREAS.filter((a) => a.city === city).map((a) => (
              <button
                key={a.name}
                className="chip"
                onClick={() => {
                  onJump()
                  map.setView([a.center.lat, a.center.lng], 16, { animate: false })
                  setOpen(false)
                }}
              >
                {a.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </Overlay>
  )
}

/* ---------- Card strip ---------- */

/** Moves the map to a place picked from the card strip, close enough that its pin stands alone. */
function FlyTo({ target }: { target?: { loc: LatLng; n: number } }) {
  const map = useMap()
  useEffect(() => {
    if (target) map.setView([target.loc.lat, target.loc.lng], Math.max(map.getZoom(), 17), { animate: true })
  }, [map, target])
  return null
}

/** Remembers where the middle of the map is, for ordering the cards. */
function TrackCenter({ into }: { into: { current: LatLng | undefined } }) {
  const map = useMap()
  const save = () => {
    const c = map.getCenter()
    into.current = { lat: c.lat, lng: c.lng }
  }
  useEffect(save)
  useMapEvents({ moveend: save })
  return null
}

/**
 * One card per place along the bottom of the map. Swiping to a card picks its
 * pin; tapping a pin brings its card to the middle.
 */
function Strip({
  cards,
  selectedId,
  savedIds,
  seenIds,
  restoring,
  origin,
  apiKey,
  showPhotos,
  onPick,
  onSkip,
  onToggleSave,
}: {
  cards: Place[]
  selectedId?: string
  savedIds: Set<string>
  seenIds: Set<string>
  /** Showing the skipped places, so the skip button puts a place back */
  restoring: boolean
  origin?: LatLng
  apiKey?: string
  showPhotos?: boolean
  onPick: (id: string) => void
  onSkip: (p: Place) => void
  onToggleSave: (p: Place) => void
}) {
  const box = useNoMapClicks<HTMLDivElement>()
  const pick = useRef(onPick)
  pick.current = onPick
  const sel = useRef(selectedId)
  sel.current = selectedId

  // A pin was tapped: bring its card to the middle.
  useEffect(() => {
    const el = box.current
    if (!el || !selectedId) return
    const card = [...el.children].find((c) => (c as HTMLElement).dataset.id === selectedId) as HTMLElement | undefined
    if (!card) return
    const left = card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2
    if (Math.abs(el.scrollLeft - left) > 4) el.scrollTo({ left, behavior: 'smooth' })
  }, [box, selectedId])

  // A swipe came to rest: pick the card in the middle.
  useEffect(() => {
    const el = box.current
    if (!el) return
    let t = 0
    const onScroll = () => {
      clearTimeout(t)
      t = window.setTimeout(() => {
        const mid = el.scrollLeft + el.clientWidth / 2
        let best: string | undefined
        let dist = Infinity
        for (const c of [...el.children] as HTMLElement[]) {
          const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid)
          if (d < dist) {
            dist = d
            best = c.dataset.id
          }
        }
        if (best && best !== sel.current) pick.current(best)
      }, 140)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      clearTimeout(t)
    }
  }, [box])

  return (
    <div ref={box} className="map-strip">
      {cards.map((p, i) => {
        const on = p.id === selectedId
        const saved = savedIds.has(p.id)
        const dist = origin ? distanceMeters(origin, p.location) : undefined
        const meta = [
          p.typeLabel,
          p.priceLevel !== undefined && p.priceLevel > 0 ? '¥'.repeat(p.priceLevel) : undefined,
          dist !== undefined ? formatDistance(dist) : undefined,
        ].filter(Boolean)
        const photos = p.photoNames ?? (p.photoName ? [p.photoName] : [])
        return (
          <article
            key={p.id}
            data-id={p.id}
            className={`strip-card ${on ? 'on' : ''} ${seenIds.has(p.id) && !on ? 'seen' : ''}`}
            onClick={() => !on && onPick(p.id)}
          >
            {/* Swiping moves between cards, so photos flip by tapping the left or right half. */}
            <div className="strip-photo" onClick={(e) => e.stopPropagation()}>
              {apiKey && photos.length > 0 && (
                <Photo placeId={p.id} photoNames={photos} apiKey={apiKey} auto={showPhotos} />
              )}
            </div>
            <div className="strip-body">
              <div className="strip-head">
                <h3>{p.name}</h3>
                {p.rating !== undefined && <b>{p.rating.toFixed(1)}</b>}
              </div>
              <div className="meta">
                {meta.map((m, k) => (
                  <span key={k}>{m}</span>
                ))}
                <OpenStatus p={p} nowText="Open" />
              </div>
              <div className="strip-actions" onClick={(e) => e.stopPropagation()}>
                {p.category !== 'shopping' && (
                  <a className="btn small tabelog" href={tabelogUrl(p)} target="_blank" rel="noreferrer">
                    Tabelog
                  </a>
                )}
                <Directions place={p} className="btn small" />
                <Reviews place={p} apiKey={apiKey} className="btn small" />
              </div>
              <div className="strip-foot" onClick={(e) => e.stopPropagation()}>
                <span className="strip-seen">
                  {i + 1} of {cards.length}
                  {seenIds.has(p.id) && !on && ' · viewed'}
                </span>
                <Share place={p} className="fav share" iconOnly />
                <NoteButton place={p} />
                <PlanButton place={p} />
                <button
                  className="fav skip"
                  onClick={() => onSkip(p)}
                  aria-label={restoring ? 'Put back on the map' : 'Skip this place'}
                  title={restoring ? 'Put back' : 'Skip'}
                >
                  <Icon name={restoring ? 'undo' : 'close'} size={16} />
                </button>
                <button
                  className={`fav ${saved ? 'on' : ''}`}
                  onClick={() => onToggleSave(p)}
                  aria-label={saved ? 'Remove from saved' : 'Save'}
                  aria-pressed={saved}
                >
                  <Icon name="heart" size={16} filled={saved} />
                </button>
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}

function CloseOnMapTap({ onTap }: { onTap: () => void }) {
  useMapEvents({ click: onTap })
  return null
}

/* ---------- The map ---------- */

interface Props {
  places: Place[]
  savedIds: Set<string>
  /** Places already looked at, and places hidden with Skip */
  seenIds: Set<string>
  skippedIds: Set<string>
  onSeen: (id: string) => void
  onSkip: (id: string, skip: boolean) => void
  /** Put every skipped place back */
  onClearSkipped: () => void
  /** Drop the search results from the map, keeping saved places */
  onClearMap: () => void
  me?: LatLng
  focus?: Place
  onToggleSave: (p: Place) => void
  /** Called with each GPS fix while the map is following the user. */
  onPosition: (p: LatLng) => void
  onError: (msg: string) => void
  loading: boolean
  onSearchArea: (b: Bounds, categories: Category[]) => void
  filter: 'all' | Category | 'saved'
  setFilter: (f: Props['filter']) => void
  /** Places open right now, as of the latest searches */
  openIds: Set<string>
  openWhen: OpenWhen | null
  setOpenWhen: (w: OpenWhen | null) => void
  apiKey?: string
  showPhotos?: boolean
}

export function MapView({
  places,
  savedIds,
  seenIds,
  skippedIds,
  onSeen,
  onSkip,
  onClearSkipped,
  onClearMap,
  me,
  focus,
  onToggleSave,
  onPosition,
  onError,
  loading,
  onSearchArea,
  filter,
  openIds,
  openWhen,
  setOpenWhen,
  setFilter,
  apiKey,
  showPhotos,
}: Props) {
  const [styleId, setStyleId] = useStored<StyleId>('mapStyle', 'liberty')
  const [styleMenu, setStyleMenu] = useState(false)
  const [jumpOpen, setJumpOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  // If the vector map can't load (offline, no WebGL) show the classic map for now.
  const [vectorFailed, setVectorFailed] = useState(false)
  const [selectedId, setSelectedId] = useState<string | undefined>(focus?.id)
  const [following, setFollowing] = useState(false)
  const heading = useHeading(following)

  useEffect(() => setSelectedId(focus?.id), [focus])

  // Saved is its own switch, so it combines with a category: Saved + Clothes = saved clothes shops.
  const [savedOnly, setSavedOnly] = useState(false)
  const cat = filter === 'saved' ? 'all' : filter
  const shown = useMemo(
    () =>
      places.filter(
        (p) => (cat === 'all' || p.category === cat) && (!savedOnly || savedIds.has(p.id)) && (!openWhen || isOpen(p, openWhen, openIds)),
      ),
    [places, cat, savedOnly, savedIds, openWhen, openIds],
  )
  // Skipped places leave the map; the Skipped chip shows only those, to put one back.
  const [showSkipped, setShowSkipped] = useState(false)
  const skippedCount = useMemo(() => shown.filter((p) => skippedIds.has(p.id)).length, [shown, skippedIds])
  useEffect(() => {
    if (showSkipped && skippedCount === 0) setShowSkipped(false)
  }, [showSkipped, skippedCount])
  // Cards walk across the map: the first is the one closest to you (or to the
  // middle of the map when you are not nearby), and each next card is the
  // closest place not yet listed. The starting point only moves when the set of
  // places changes, so swiping, saving or skipping never reshuffles the row.
  const center = useRef<LatLng>(undefined)
  const anchor = useRef<{ key: string; loc: LatLng }>(undefined)
  const cards = useMemo(() => {
    const left = shown.filter((p) => skippedIds.has(p.id) === showSkipped)
    if (left.length === 0) return left
    const key = `${filter}|${savedOnly}|${JSON.stringify(openWhen)}|${showSkipped}|${shown.length}`
    if (anchor.current?.key !== key) {
      const nearMe = me && left.some((p) => distanceMeters(me, p.location) < 3000)
      anchor.current = { key, loc: (nearMe ? me : center.current) ?? me ?? left[0].location }
    }
    const out: Place[] = []
    let at = anchor.current.loc
    while (left.length > 0) {
      let best = 0
      for (let i = 1; i < left.length; i++) {
        if (distanceMeters(at, left[i].location) < distanceMeters(at, left[best].location)) best = i
      }
      const [next] = left.splice(best, 1)
      out.push(next)
      at = next.location
    }
    return out
    // `me` is read only when the starting point is chosen, so walking around does not reshuffle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, skippedIds, showSkipped, filter, savedOnly, openWhen])
  const selected = cards.find((p) => p.id === selectedId)
  const [flyTo, setFlyTo] = useState<{ loc: LatLng; n: number }>()
  const points = [...cards.map((p) => p.location), ...(me ? [me] : [])]

  // Looking at a place marks it as viewed.
  const seenRef = useRef(onSeen)
  seenRef.current = onSeen
  const selectedKnown = selected?.id
  useEffect(() => {
    if (selectedKnown) seenRef.current(selectedKnown)
  }, [selectedKnown])

  const pickCard = (id: string) => {
    const p = cards.find((c) => c.id === id)
    if (!p) return
    setFollowing(false)
    setSelectedId(id)
    setFlyTo({ loc: p.location, n: Date.now() })
  }
  const skipCard = (p: Place) => {
    const i = cards.findIndex((c) => c.id === p.id)
    const next = cards[i + 1] ?? cards[i - 1]
    onSkip(p.id, !showSkipped)
    if (next && p.id === selectedId) pickCard(next.id)
  }
  const start = focus?.location ?? me ?? TOKYO

  // Follow me: keep reading GPS while following.
  const report = useRef({ onPosition, onError })
  report.current = { onPosition, onError }
  useEffect(() => {
    if (!following) return
    if (!navigator.geolocation) {
      report.current.onError('This browser has no location support.')
      setFollowing(false)
      return
    }
    const id = navigator.geolocation.watchPosition(
      (p) => report.current.onPosition({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => {
        report.current.onError(
          e.code === e.PERMISSION_DENIED
            ? 'Location permission was denied. Allow it in your browser settings.'
            : 'Could not get your location.',
        )
        setFollowing(false)
      },
      { enableHighAccuracy: true, maximumAge: 5000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [following])

  const toggleFollow = () => {
    if (!following) {
      // iPhones only share the compass after an explicit tap-time request.
      const D = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
      D?.requestPermission?.().catch(() => {})
    }
    setFollowing(!following)
  }

  const userIcon = useMemo(() => meIcon(heading), [heading])

  return (
    <div className="map-wrap">
      {showSkipped ? (
        // Looking at the skipped places: the row turns into a short title with a way back.
        <div className="map-filters">
          <button className="chip" onClick={() => setShowSkipped(false)}>
            ‹ Back
          </button>
          <span className="chip on static">Skipped ({skippedCount})</span>
          <button className="chip action" onClick={onClearSkipped}>
            Put all back
          </button>
        </div>
      ) : (
        <div className="map-filters">
          {(['all', ...CATEGORIES] as const).map((f) => (
            <button key={f} className={`chip ${cat === f ? 'on' : ''}`} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f === 'food' ? 'Food' : f === 'cafe' ? 'Cafés' : 'Clothes'}
            </button>
          ))}
          <button
            className={`chip saved-toggle ${savedOnly ? 'on' : ''}`}
            onClick={() => setSavedOnly(!savedOnly)}
            aria-pressed={savedOnly}
            aria-label="Show only saved places"
            title="Only saved"
          >
            <Icon name="heart" size={15} filled={savedOnly} />
          </button>
          <OpenFilter value={openWhen} onChange={setOpenWhen} className="chip" short />
          <button
            className="chip more-btn"
            onClick={() => {
              setStyleMenu(false)
              setJumpOpen(false)
              setMoreOpen(!moreOpen)
            }}
            aria-label="More map options"
            aria-expanded={moreOpen}
          >
            <Icon name="dots" size={18} />
            {skippedCount > 0 && <span className="badge">{skippedCount}</span>}
          </button>
        </div>
      )}
      {moreOpen && !showSkipped && (
        <div className="style-menu more-menu" role="menu">
          <button
            role="menuitem"
            disabled={skippedCount === 0}
            onClick={() => {
              setMoreOpen(false)
              setSelectedId(undefined)
              setShowSkipped(true)
            }}
          >
            {skippedCount > 0 ? `Show skipped (${skippedCount})` : 'No skipped places'}
          </button>
          <button
            role="menuitem"
            disabled={skippedCount === 0}
            onClick={() => {
              setMoreOpen(false)
              onClearSkipped()
            }}
          >
            Put all skipped back
          </button>
          <button
            role="menuitem"
            disabled={!places.some((p) => !savedIds.has(p.id))}
            onClick={() => {
              setMoreOpen(false)
              setSelectedId(undefined)
                        onClearMap()
            }}
          >
            Clear map (keeps saved)
          </button>
        </div>
      )}
      <MapContainer center={[start.lat, start.lng]} zoom={15} minZoom={3} maxZoom={19} className="map" zoomControl={false}>
        {styleId === 'local' || vectorFailed ? (
          <TileLayer attribution={OSM_ATTR} maxZoom={19} url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        ) : (
          <VectorBase styleId={styleId} onFail={() => setVectorFailed(true)} />
        )}
        <Fit points={points} focus={focus?.location} fitKey={`${filter}|${savedOnly}|${focus?.id ?? ''}`} />
        <FollowControl following={following} setFollowing={setFollowing} me={me} />
        <CloseOnMapTap
          onTap={() => {
            setSelectedId(undefined)
                    setStyleMenu(false)
            setJumpOpen(false)
            setMoreOpen(false)
          }}
        />
        <JumpTo
          open={jumpOpen}
          setOpen={(b) => {
            setJumpOpen(b)
            if (b) setStyleMenu(false)
          }}
          onJump={() => {
            setFollowing(false)
            setSelectedId(undefined)
          }}
        />
        <Pins
          places={cards}
          savedIds={savedIds}
          seenIds={seenIds}
          selectedId={selectedId}
          onSelect={(p) => setSelectedId(p.id)}
        />
        <FlyTo target={flyTo} />
        <TrackCenter into={center} />
        {me && <Marker position={[me.lat, me.lng]} icon={userIcon} interactive={false} zIndexOffset={1000} />}

        <Overlay className="map-controls">
          <button
            className={`round ${following ? 'on' : ''}`}
            onClick={toggleFollow}
            aria-label={following ? 'Stop following me' : 'Follow me'}
            aria-pressed={following}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z" fill="currentColor" />
            </svg>
          </button>
          <button className="round" onClick={() => {
              setJumpOpen(false)
              setStyleMenu((v) => !v)
            }} aria-label="Map style" aria-expanded={styleMenu}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          {styleMenu && (
            <div className="style-menu" role="menu">
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  role="menuitemradio"
                  aria-checked={styleId === s.id}
                  className={styleId === s.id ? 'on' : ''}
                  onClick={() => {
                    setVectorFailed(false)
                    setStyleId(s.id)
                    setStyleMenu(false)
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </Overlay>

        {(
          <SearchHere
            loading={loading}
            raised={cards.length > 0}
            onSearch={(b) => {
              // Search only for the category shown. New results are not saved yet, so the Saved switch turns off to show them.
              setSavedOnly(false)
              setShowSkipped(false)
              onSearchArea(b, cat === 'all' ? CATEGORIES : [cat])
            }}
          />
        )}

        {loading && (
          <div className="map-loader">
            <Loader text="Searching this area…" />
          </div>
        )}

        {cards.length > 0 && (
          <Strip
            cards={cards}
            selectedId={selectedId}
            savedIds={savedIds}
            seenIds={seenIds}
            restoring={showSkipped}
            origin={me}
            apiKey={apiKey}
            showPhotos={showPhotos}
            onPick={pickCard}
            onSkip={skipCard}
            onToggleSave={onToggleSave}
          />
        )}

      </MapContainer>
    </div>
  )
}
