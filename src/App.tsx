import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { OpenWhenContext } from './components/OpenStatus'
import './App.css'
import { AREAS, CITIES, cityOf } from './areas'
import { EditSaved } from './components/EditSaved'
import { MapView } from './components/MapView'
import { Icon } from './components/Icon'
import { Loader } from './components/Logo'
import { AddToDay, PlanView, ShareSheet } from './components/Plan'
import { PlaceCard } from './components/PlaceCard'
import { SearchPanel, type SearchRequest } from './components/SearchPanel'
import { Settings } from './components/Settings'
import { KeySetup, Splash, Welcome } from './components/Welcome'
import { distanceMeters, getCurrentPosition } from './geo'
import { tabelogBrowseUrl } from './links'
import { searchBounds, searchMore, searchPlaces, type Bounds, type MoreCursor } from './places'
import { EMPTY_PLAN, PlanContext, toSharedList, tripDays, type Plan } from './plan'
import { useStored } from './storage'
import { isOpen, openPhrase, type OpenWhen } from './hours'
import { OpenFilter } from './components/OpenFilter'
import { useCloudSync } from './sync'
import { CitiesView, CityNoteCard, CityNoteSheet, NoteSheet } from './components/Notes'
import { NotesContext, hasNote, makeNote, today, type CityNotes, type PlaceNotes } from './notes'
import { AddTripSheet, TripsView } from './components/Trips'
import { TRIP_HASH, decodeTrip, mergeTrip, type Trip, type Trips } from './trips'
import { CATEGORIES, type Category, type LatLng, type Place } from './types'

type Tab = Category | 'saved' | 'map'
type Sort = 'distance' | 'rating'

const ENV_KEY = (import.meta.env.VITE_GOOGLE_PLACES_KEY as string | undefined) ?? ''
const DEFAULT_REQ: SearchRequest = { mode: 'nearby', keyword: '', radius: 1000 }

interface Results {
  places: Place[]
  origin?: LatLng
  label: string
  more?: MoreCursor
  /**
   * Where each "Show more" batch starts in `places`. Batches are listed one
   * after another (each sorted on its own), so new places appear below the
   * ones already seen instead of being scattered among them by the sort.
   */
  cuts?: number[]
  /** Identifies the search that produced this, for reuse */
  cacheKey?: string
  /** True when shown from an earlier identical search instead of asking Google */
  reused?: boolean
  /** Tabelog's own listing for the same search (food only) */
  tabelogBrowse?: string
  tabelogLabel?: string
}

const TAB_TITLE: Record<Category, string> = { food: 'Eat', cafe: 'Cafés', shopping: 'Shop' }
const NOUN: Record<Category, string> = { food: 'restaurants', cafe: 'cafés and sweets', shopping: 'shops' }
const FILTER_LABEL: Record<Category, string> = { food: 'Food', cafe: 'Cafés', shopping: 'Clothes' }

export default function App() {
  const [tab, setTab] = useStored<Tab>('tab', 'food')
  const [apiKey, setApiKey] = useStored('apiKey', ENV_KEY)
  // Whether the first photo loads without a tap. Each photo is a billed Google request.
  const [showPhotos, setShowPhotos] = useStored('photosAuto', true)
  const [saved, setSaved] = useStored<Place[]>('saved', [])
  const [storedReq, setLastReq] = useStored<Partial<Record<Category, SearchRequest>>>('lastReq', {})
  // Phones that stored this before a category existed have no entry for it yet.
  const lastReq: Record<Category, SearchRequest> = {
    food: DEFAULT_REQ,
    cafe: DEFAULT_REQ,
    shopping: DEFAULT_REQ,
    ...storedReq,
  }
  // Results last only for this app session: Google's terms don't allow keeping them longer.
  const [results, setResults] = useStored<Record<Category, Results | null>>(
    'results',
    { food: null, cafe: null, shopping: null },
    { session: true },
  )
  /** Recent searches, so repeating one costs nothing. Cleared when the app closes. */
  const searchCache = useRef(new Map<string, { at: number; res: Results }>())
  const CACHE_MS = 30 * 60 * 1000
  const searchedAreas = useRef(new Set<string>())
  const [sort, setSort] = useStored<Sort>('sort', 'distance')
  const [me, setMe] = useState<LatLng>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sheet, setSheet] = useState<'settings' | null>(null)
  const [editing, setEditing] = useState<Place | null>(null)
  const [mapFocus, setMapFocus] = useState<Place>()
  const [mapFilter, setMapFilter] = useState<'all' | Category | 'saved'>('all')
  const [savedFilter, setSavedFilter] = useState<'all' | Category>('all')
  const [savedCity, setSavedCity] = useState('all')
  // One filter for the lists and the map: open now, or open at a day and time. Not remembered between visits.
  const [openWhen, setOpenWhen] = useState<OpenWhen | null>(null)
  const [savedView, setSavedView] = useStored<'places' | 'plan' | 'trips' | 'notes'>('savedView', 'places')
  // Your notes on places and cities. Kept apart from Saved, so un-hearting a place keeps its note.
  const [notes, setNotes] = useStored<PlaceNotes>('notes', {})
  const [cityNotes, setCityNotes] = useStored<CityNotes>('cityNotes', {})
  const [trips, setTrips] = useStored<Trips>('trips', {})
  // A trip link that was opened: asked about once you are signed in.
  const [incoming, setIncoming] = useState<Trip | null>(null)
  useEffect(() => {
    if (location.hash.startsWith(TRIP_HASH))
      decodeTrip(location.hash)
        .then(setIncoming)
        .catch(() => setError('That trip link is incomplete. Copy the whole link and try again.'))
  }, [])
  const clearTripLink = () => {
    history.replaceState(null, '', location.pathname + location.search)
    setIncoming(null)
  }
  const [noting, setNoting] = useState<{ place: Place; city?: string; kind?: 'stay' } | null>(null)
  const [cityNoting, setCityNoting] = useState<string | null>(null)
  const [plan, setPlan] = useStored<Plan>('plan', EMPTY_PLAN)
  const [planning, setPlanning] = useState<Place | null>(null)
  const [sharingList, setSharingList] = useState(false)

  // Map progress: ids only, which is all Google's terms let us keep.
  const [seen, setSeen] = useStored<string[]>('seen', [])
  const [skipped, setSkipped] = useStored<string[]>('skipped', [])
  const seenIds = useMemo(() => new Set(seen), [seen])
  const skippedIds = useMemo(() => new Set(skipped), [skipped])
  const markSeen = useCallback((id: string) => setSeen((s) => (s.includes(id) ? s : [...s, id].slice(-3000))), [setSeen])
  const setSkip = useCallback(
    (id: string, skip: boolean) =>
      setSkipped((s) => (skip ? (s.includes(id) ? s : [...s, id].slice(-3000)) : s.filter((x) => x !== id))),
    [setSkipped],
  )

  const cloud = useCloudSync({
    saved,
    apiKey,
    showPhotos: false, // no longer synced; kept so older account documents stay valid
    setSaved,
    setApiKey,
    setShowPhotos: () => {},
    seen,
    skipped,
    setSeen,
    setSkipped,
    plan,
    setPlan,
    notes,
    setNotes,
    cityNotes,
    setCityNotes,
    trips,
    setTrips,
  })

  const [guest, setGuest] = useStored('guest', false)
  const [skipKey, setSkipKey] = useState(false)
  const signedIn = cloud.user !== null
  useEffect(() => {
    // Signing in ends guest mode, so signing out later returns to the welcome screen.
    if (signedIn) setGuest(false)
  }, [signedIn, setGuest])

  const savedIds = useMemo(() => new Set(saved.map((p) => p.id)), [saved])
  // Notes used to live on the saved place itself; move any of those into the notes list.
  useEffect(() => {
    if (!saved.some((p) => p.note)) return
    setNotes((n) => {
      const out = { ...n }
      for (const p of saved) if (p.note && !out[p.id]) out[p.id] = makeNote(p, p.note, undefined)!
      return out
    })
    setSaved((s) => s.map((p) => (p.note ? { ...p, note: undefined } : p)))
  }, [saved, setSaved, setNotes])
  const notesCtx = useMemo(
    () => ({
      notes,
      cityNotes,
      openNote: (place: Place, city?: string, kind?: 'stay') => setNoting({ place, city, kind }),
      openCity: (c: string) => setCityNoting(c),
      uid: cloud.user?.uid,
    }),
    [notes, cityNotes, cloud.user?.uid],
  )
  // A message belongs to the screen it came up on: leaving that screen clears it.
  useEffect(() => setError(''), [tab])
  // A place put on a day is also saved, since the plan is made of saved places.
  const planCtx = useMemo(
    () => ({
      plan,
      openAdd: (p: Place) => {
        setSaved((s) => (s.some((x) => x.id === p.id) ? s : [{ ...p, reviews: undefined }, ...s]))
        setPlanning(p)
      },
    }),
    [plan, setSaved],
  )

  const locate = async () => {
    const pos = await getCurrentPosition()
    setMe(pos)
    return pos
  }

  const toggleSave = (p: Place) =>
    setSaved((s) => (s.some((x) => x.id === p.id) ? s.filter((x) => x.id !== p.id) : [{ ...p, reviews: undefined }, ...s]))

  const upsertSaved = (p: Place) =>
    setSaved((s) => (s.some((x) => x.id === p.id) ? s.map((x) => (x.id === p.id ? p : x)) : [p, ...s]))

  const runSearch = async (category: Category, req: SearchRequest, force = false) => {
    setLastReq((r) => ({ ...r, [category]: req }))
    if (!apiKey) {
      setSheet('settings')
      return
    }
    setError('')
    setLoading(true)
    try {
      let origin: LatLng | undefined
      let center: LatLng | undefined
      let label: string
      if (req.mode === 'nearby') {
        origin = center = await locate()
        label = 'near you'
      } else {
        const known = AREAS.find((a) => `${a.name}, ${a.city}` === req.areaName)
        center = known?.center
        label = `in ${req.areaName}`
        // Distance is always from where you are, never from the area's centre.
        // Use the last GPS fix; if there is none, ask in the background so the search
        // is not held up. With no location, no distance is shown.
        origin = me
        if (!me) locate().catch(() => {})
      }
      // Same search from (about) the same spot within 30 minutes: reuse it.
      const cacheKey = JSON.stringify([
        category,
        req.mode,
        req.mode === 'area' ? req.areaName : [center!.lat.toFixed(3), center!.lng.toFixed(3), req.radius],
        req.keyword.trim().toLowerCase(),
      ])
      const hit = searchCache.current.get(cacheKey)
      if (!force && hit && Date.now() - hit.at < CACHE_MS) {
        setResults((r) => ({
          ...r,
          [category]: origin
            ? { ...hit.res, origin, reused: true }
            : { ...hit.res, reused: true },
        }))
        return
      }
      const { places, more } = await searchPlaces({
        apiKey,
        category,
        keyword: req.keyword,
        center,
        radiusMeters: req.mode === 'nearby' ? req.radius : 1500,
        areaName: req.mode === 'area' ? req.areaName : undefined,
      })
      // Tabelog link for the same place: the chosen area, or the preset area you are standing in.
      const area =
        req.mode === 'area'
          ? AREAS.find((a) => `${a.name}, ${a.city}` === req.areaName)
          : AREAS.map((a) => ({ a, d: distanceMeters(center!, a.center) }))
              .filter((x) => x.d < 2000)
              .sort((x, y) => x.d - y.d)[0]?.a
      const areaJa = area?.ja ?? (req.mode === 'area' ? req.areaName : undefined)
      const tabelogBrowse =
        category !== 'shopping' && areaJa
          ? tabelogBrowseUrl({
              areaJa,
              areaPath: area?.tabelog,
              pref: area ? { Tokyo: 'tokyo', Osaka: 'osaka', Sapporo: 'hokkaido' }[area.city] : undefined,
              keyword: req.keyword.trim() || (category === 'cafe' ? 'cafe' : ''),
            })
          : undefined
      const tabelogLabel = area ? `in ${area.name}` : label
      const res: Results = { places, origin, label, tabelogBrowse, tabelogLabel, more, cacheKey }
      searchCache.current.set(cacheKey, { at: Date.now(), res })
      setResults((r) => ({ ...r, [category]: res }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const mergePlaces = (a: Place[], b: Place[]) => {
    const ids = new Set(a.map((p) => p.id))
    return [...a, ...b.filter((p) => !ids.has(p.id))]
  }

  const loadMore = async (category: Category) => {
    const cur = results[category]
    if (!cur?.more) return
    setError('')
    setLoading(true)
    try {
      const next = await searchMore(apiKey, cur.more, category)
      setResults((r) => {
        const now = r[category]
        if (!now) return r
        const places = mergePlaces(now.places, next.places)
        const cuts = places.length > now.places.length ? [...(now.cuts ?? []), now.places.length] : now.cuts
        const merged = { ...now, places, cuts, more: next.more }
        const cached = now.cacheKey ? searchCache.current.get(now.cacheKey) : undefined
        if (cached) cached.res = merged // keep the extra pages for a repeat of this search
        return { ...r, [category]: merged }
      })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  /** Map tab: look for places inside the part of the map on screen. */
  const searchMapArea = async (bounds: Bounds, categories: Category[]) => {
    if (!apiKey) {
      setSheet('settings')
      return
    }
    // Tapping again without moving the map would only repeat the same request.
    const areaKey = JSON.stringify([
      categories,
      [bounds.south, bounds.west, bounds.north, bounds.east].map((n) => n.toFixed(3)),
    ])
    if (searchedAreas.current.has(areaKey)) {
      setError('This part of the map is already loaded. Move or zoom the map to find more.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const found = await Promise.all(categories.map((c) => searchBounds(apiKey, c, bounds)))
      searchedAreas.current.add(areaKey)
      setResults((r) => {
        const out = { ...r }
        categories.forEach((c, i) => {
          const now = r[c]
          out[c] = now
            ? { ...now, places: mergePlaces(now.places, found[i]) }
            : { places: found[i], origin: me, label: 'on the map' }
        })
        return out
      })
      if (found.every((f) => f.length === 0)) setError('Nothing found in this part of the map.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const sorted = (list: Place[], origin?: LatLng) => {
    const copy = [...list]
    if (sort === 'rating') {
      copy.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.ratingCount ?? 0) - (a.ratingCount ?? 0))
    } else if (origin) {
      copy.sort((a, b) => distanceMeters(origin, a.location) - distanceMeters(origin, b.location))
    }
    return copy
  }

  const mapPlaces = useMemo(() => {
    const byId = new Map<string, Place>()
    for (const c of CATEGORIES) results[c]?.places.forEach((p) => byId.set(p.id, p))
    saved.forEach((p) => byId.set(p.id, p))
    return [...byId.values()]
  }, [results, saved])

  const showOnMap = (p: Place) => {
    setMapFocus(p)
    setMapFilter('all')
    setTab('map')
  }

  // Open/closed as of the latest searches. A saved place's stored copy can be days old, so it doesn't count.
  const openIds = useMemo(() => {
    const ids = new Set<string>()
    for (const c of CATEGORIES) results[c]?.places.forEach((p) => p.openNow === true && ids.add(p.id))
    return ids
  }, [results])

  const category: Category | null = tab === 'food' || tab === 'cafe' || tab === 'shopping' ? tab : null
  const current = category ? results[category] : null
  // Places skipped on the map stay out of the lists too, on every new search.
  // "Open" hides places that are closed then or whose hours Google doesn't know.
  const passes = (p: Place) => !skippedIds.has(p.id) && (!openWhen || isOpen(p, openWhen))
  const listed = current ? current.places.filter(passes) : []
  const hiddenCount = current ? current.places.filter((p) => skippedIds.has(p.id)).length : 0
  const closedCount = current && openWhen ? current.places.filter((p) => !skippedIds.has(p.id) && !isOpen(p, openWhen)).length : 0
  // The first results, then one group per "Show more".
  const groups = current
    ? [0, ...(current.cuts ?? [])]
        .map((from, i, starts) => current.places.slice(from, starts[i + 1]).filter(passes))
        .filter((g, i) => i === 0 || g.length > 0)
    : []
  /** Put every batch back into one list, sorted together. */
  const mergeGroups = () =>
    setResults((r) => {
      const out = { ...r }
      for (const c of CATEGORIES) if (out[c]?.cuts) out[c] = { ...out[c]!, cuts: undefined }
      return out
    })
  // Cities that have saved places, in trip order; the city filter only shows when there is a choice.
  const savedCities = [...CITIES, 'Other'].filter((c) => saved.some((p) => cityOf(p.location) === c))
  const cityFilter = savedCities.includes(savedCity) ? savedCity : 'all'
  const savedShown = saved.filter(
    (p) => (savedFilter === 'all' || p.category === savedFilter) && (cityFilter === 'all' || cityOf(p.location) === cityFilter),
  )

  // What a shared list is called, from the filters in use: "My saved clothes shops in Tokyo".
  const listTitle = `My saved ${
    savedFilter === 'all' ? 'places' : savedFilter === 'food' ? 'restaurants' : savedFilter === 'cafe' ? 'cafés' : 'clothes shops'
  }${cityFilter === 'all' ? ' in Japan' : cityFilter === 'Other' ? '' : ` in ${cityFilter}`}`

  // Sign-in comes first, then the API key, then the app.
  if (cloud.status === 'loading') return <Splash text="Loading…" />
  if (cloud.enabled && !signedIn && !guest)
    return (
      <>
        <Welcome cloud={cloud} onGuest={() => setGuest(true)} />
      </>
    )
  if (signedIn && !cloud.loaded)
    return (
      <>
        <Splash text="Loading your account…" />
      </>
    )
  if (!apiKey && !skipKey) {
    return (
      <>
        <KeySetup cloud={cloud} onSave={setApiKey} onSkip={() => setSkipKey(true)} />
      </>
    )
  }

  return (
    <PlanContext.Provider value={planCtx}>
    <NotesContext.Provider value={notesCtx}>
    <OpenWhenContext.Provider value={openWhen}>
    <div className="app">
      <header className="top">
        <div>
          <div className="kicker">
            {tab === 'map'
              ? 'Explore'
              : tab === 'saved' && savedView === 'plan' && tripDays(plan).length > 0
                ? `${tripDays(plan).length} days`
                : tab === 'saved' && savedView === 'trips'
                ? `${Object.keys(trips).length} ${Object.keys(trips).length === 1 ? 'trip' : 'trips'}`
                : tab === 'saved'
                ? `${saved.length} ${saved.length === 1 ? 'place' : 'places'}`
                : lastReq[tab].mode === 'area' && lastReq[tab].areaName
                  ? lastReq[tab].areaName
                  : 'Near me'}
          </div>
          <h1>{category ? TAB_TITLE[category] : tab === 'saved' ? 'Saved' : 'Map'}</h1>
        </div>
        <button className="icon-btn" onClick={() => setSheet('settings')} aria-label="Settings">
          <Icon name="gear" size={20} />
          {cloud.user && <span className={`sync-dot ${cloud.status}`} title={cloud.status} />}
        </button>
      </header>

      <main className={tab === 'map' ? 'main map-main' : 'main'}>
        {!apiKey && tab !== 'map' && (
          <div className="banner">
            Add your Google Places API key in <button onClick={() => setSheet('settings')}>Settings</button> to
            start searching.
          </div>
        )}
        {error && (
          <div className="banner error" role="alert">
            <span>{error}</span>
            <button className="banner-close" onClick={() => setError('')} aria-label="Dismiss">
              <Icon name="close" size={16} />
            </button>
          </div>
        )}

        {category && (
          <>
            <SearchPanel
              key={category}
              category={category}
              loading={loading}
              initial={lastReq[category]}
              onSearch={(r) => runSearch(category, r)}
            />
            {current && (
              <div className="results-head">
                <span>
                  {listed.length} {NOUN[category]} {current.label}
                  {current.reused && (
                    <button className="link refresh" onClick={() => runSearch(category, lastReq[category], true)}>
                      ↻ refresh
                    </button>
                  )}
                </span>
                <OpenFilter value={openWhen} onChange={setOpenWhen} />
                <select
                  value={sort}
                  onChange={(e) => {
                    // Choosing a sort order sorts everything loaded so far together.
                    mergeGroups()
                    setSort(e.target.value as Sort)
                  }}
                >
                  <option value="distance">Closest to me</option>
                  <option value="rating">Top rated</option>
                </select>
              </div>
            )}
            {current?.tabelogBrowse && (
              <a className="browse-tabelog" href={current.tabelogBrowse} target="_blank" rel="noreferrer">
                Browse Tabelog's own list {current.tabelogLabel ?? current.label} ›
              </a>
            )}
            {loading && <Loader text={current ? 'Loading…' : `Finding ${NOUN[category]}…`} />}
            {current?.places.length === 0 && <p className="empty">Nothing found. Try a wider radius.</p>}
            {current && closedCount > 0 && (
              <p className="hint closed-note">
                {listed.length === 0 && openWhen ? `Nothing here is open ${openPhrase(openWhen)}. ` : ''}
                {closedCount} closed or without hours {closedCount === 1 ? 'is' : 'are'} hidden.{' '}
                <button className="link" onClick={() => setOpenWhen(null)}>
                  Show all
                </button>
              </p>
            )}
            {groups.map((group, gi) => (
              <div key={gi} className="list">
                {gi > 0 && (
                  <div className="more-divider">
                    <span>
                      {group.length} more {group.length === 1 ? 'place' : 'places'}
                    </span>
                    <button className="link" onClick={mergeGroups}>
                      Sort all together
                    </button>
                  </div>
                )}
                {current &&
                  sorted(group, me ?? current.origin).map((p) => (
                    <PlaceCard
                      key={p.id}
                      place={savedIds.has(p.id) ? (saved.find((s) => s.id === p.id) ?? p) : p}
                      origin={me ?? current.origin}
                      saved={savedIds.has(p.id)}
                      onToggleSave={toggleSave}
                      apiKey={apiKey}
                      showPhoto={showPhotos}
                      onShowOnMap={showOnMap}
                    />
                  ))}
              </div>
            ))}
            {hiddenCount > 0 && (
              <p className="hint skipped-note">
                {hiddenCount} skipped {hiddenCount === 1 ? 'place is' : 'places are'} hidden. Bring them back from the
                Skipped chip on the Map.
              </p>
            )}
            {current?.more && (
              <button className="btn more" onClick={() => loadMore(category)} disabled={loading}>
                {loading ? 'Loading…' : 'Show more'}
              </button>
            )}
            {!current && apiKey && (
              <p className="empty">
                Tap Search to see {NOUN[category]} around you, or pick an area.
              </p>
            )}
          </>
        )}

        {tab === 'saved' && (
          <>
            <div className="segmented saved-view" role="tablist">
              <button className={savedView === 'places' ? 'on' : ''} onClick={() => setSavedView('places')}>
                Places
              </button>
              <button className={savedView === 'plan' ? 'on' : ''} onClick={() => setSavedView('plan')}>
                Plan
              </button>
              <button className={savedView === 'trips' ? 'on' : ''} onClick={() => setSavedView('trips')}>
                Trips
              </button>
              <button className={savedView === 'notes' ? 'on' : ''} onClick={() => setSavedView('notes')}>
                Cities
              </button>
            </div>
            {savedView === 'plan' ? (
              <PlanView plan={plan} setPlan={setPlan} saved={saved} onShowOnMap={showOnMap} apiKey={apiKey} />
            ) : savedView === 'trips' ? (
              <TripsView key={incoming ? 'in' : ''} trips={trips} setTrips={setTrips} cityNotes={cityNotes} apiKey={apiKey} showPhotos={showPhotos} />
            ) : savedView === 'notes' ? (
              <CitiesView
                notes={notes}
                cityNotes={cityNotes}
                saved={saved}
                onAddCity={(c) => setCityNotes((all) => (all[c] ? all : { ...all, [c]: { at: today() } }))}
                onRemoveCity={(c) =>
                  setCityNotes((all) => {
                    const out = { ...all }
                    delete out[c]
                    return out
                  })
                }
                onShowOnMap={showOnMap}
              />
            ) : (
              <>
            <div className="saved-bar">
              <div className="chips">
                {(['all', ...CATEGORIES] as const).map((f) => (
                  <button
                    key={f}
                    className={`chip ${savedFilter === f ? 'on' : ''}`}
                    onClick={() => setSavedFilter(f)}
                  >
                    {f === 'all' ? 'All' : FILTER_LABEL[f]}
                  </button>
                ))}
              </div>
              <button className="btn primary small share-list" onClick={() => setSharingList(true)} disabled={savedShown.length === 0}>
                <Icon name="share" size={14} />
                Share
              </button>
            </div>
            {savedCities.length > 1 && (
              <div className="chips city-chips">
                {['all', ...savedCities].map((c) => (
                  <button key={c} className={`chip ${cityFilter === c ? 'on' : ''}`} onClick={() => setSavedCity(c)}>
                    {c === 'all' ? 'All cities' : c}
                  </button>
                ))}
              </div>
            )}
            {(CITIES as readonly string[]).includes(cityFilter) && (
              <CityNoteCard city={cityFilter} note={cityNotes[cityFilter]} onEdit={() => setCityNoting(cityFilter)} />
            )}
            {me === undefined && saved.length > 0 && (
              <button
                className="link"
                onClick={() =>
                  locate().catch((e) =>
                    // Saved has no "search by area", so say what to do here instead.
                    setError(
                      /denied/.test(e.message)
                        ? 'Location is turned off for this app, so distances can\'t be shown. On iPhone: Settings, Privacy & Security, Location Services, Safari Websites.'
                        : 'Could not get your location. Try again in a moment.',
                    ),
                  )
                }
              >
                Show walking distance from me
              </button>
            )}
            {savedShown.length === 0 && saved.length > 0 && <p className="empty">Nothing saved matches these filters.</p>}
            {saved.length === 0 && (
              <p className="empty">Tap the heart on a place to save it.</p>
            )}
            <div className="list">
              {(me
                ? [...savedShown].sort((a, b) => distanceMeters(me, a.location) - distanceMeters(me, b.location))
                : savedShown
              ).map((p) => (
                <PlaceCard
                  key={p.id}
                  place={p}
                  origin={me}
                  saved
                  onToggleSave={toggleSave}
                  apiKey={apiKey}
                  showPhoto={showPhotos}
                  onShowOnMap={showOnMap}
                  onEditNote={setEditing}
                />
              ))}
            </div>
              </>
            )}
          </>
        )}

        {tab === 'map' && (
          <MapView
            places={mapPlaces}
            openIds={openIds}
            openWhen={openWhen}
            setOpenWhen={setOpenWhen}
            savedIds={savedIds}
            seenIds={seenIds}
            skippedIds={skippedIds}
            onSeen={markSeen}
            onSkip={setSkip}
            onClearSkipped={() => setSkipped([])}
            onClearMap={() => {
              // Saved places stay; the next Search this area starts from an empty map.
              setResults({ food: null, cafe: null, shopping: null })
              searchedAreas.current.clear()
              setError('')
            }}
            me={me}
            focus={mapFocus}
            onToggleSave={toggleSave}
            loading={loading}
            onSearchArea={searchMapArea}
            onPosition={setMe}
            onError={setError}
            apiKey={apiKey}
            showPhotos={showPhotos}
            filter={mapFilter}
            setFilter={(f) => {
              setMapFocus(undefined)
              setMapFilter(f)
            }}
          />
        )}
      </main>

      <nav className="tabs">
        {(
          [
            ['food', 'food', 'Eat'],
            ['cafe', 'cup', 'Cafés'],
            ['shopping', 'shop', 'Shop'],
            ['map', 'map', 'Map'],
            ['saved', 'heart', 'Saved'],
          ] as const
        ).map(([t, icon, label]) => (
          <button
            key={t}
            className={tab === t ? 'on' : ''}
            onClick={() => {
              if (t === 'map') setMapFocus(undefined)
              setTab(t)
            }}
          >
            <Icon name={icon} filled={icon === 'heart' && tab === t} />
            {label}
            {t === 'saved' && saved.length > 0 && <span className="badge">{saved.length}</span>}
          </button>
        ))}
      </nav>

      {sheet === 'settings' && (
        <Settings
          apiKey={apiKey}
          setApiKey={setApiKey}
          showPhotos={showPhotos}
          setShowPhotos={setShowPhotos}
          onClose={() => setSheet(null)}
          cloud={cloud}
        />
      )}
      {sharingList && (
        <ShareSheet
          title={listTitle}
          places={savedShown}
          make={(names, photos, n) => toSharedList(savedShown, listTitle, names, photos, n)}
          defaultPics={1}
          apiKey={apiKey}
          onClose={() => setSharingList(false)}
        />
      )}
      {editing && <EditSaved place={editing} onSave={upsertSaved} onClose={() => setEditing(null)} />}
      {noting && (
        <NoteSheet
          key={noting.place.id}
          place={noting.place}
          city={noting.city}
          kind={noting.kind}
          note={notes[noting.place.id]}
          onSave={(id, n) =>
            setNotes((all) => {
              const out = { ...all }
              if (n && hasNote(n)) out[id] = n
              else delete out[id]
              return out
            })
          }
          onClose={() => setNoting(null)}
        />
      )}
      {cityNoting && (
        <CityNoteSheet
          key={cityNoting}
          city={cityNoting}
          note={cityNotes[cityNoting]}
          onSave={(c, n) =>
            setCityNotes((all) => {
              const out = { ...all }
              // An emptied note keeps the city in your list; Remove on its page takes it off.
              out[c] = n ?? { at: today() }
              return out
            })
          }
          onClose={() => setCityNoting(null)}
        />
      )}
      {incoming && (
        <AddTripSheet
          trip={incoming}
          trips={trips}
          onAdd={() => {
            setTrips((all) => mergeTrip(all, incoming).trips)
            localStorage.setItem('tripOpen', JSON.stringify(incoming.id))
            setSavedView('trips')
            setTab('saved')
            clearTripLink()
          }}
          onClose={clearTripLink}
        />
      )}
      {planning && <AddToDay place={planning} plan={plan} setPlan={setPlan} onClose={() => setPlanning(null)} />}
    </div>
    </OpenWhenContext.Provider>
    </NotesContext.Provider>
    </PlanContext.Provider>
  )
}
