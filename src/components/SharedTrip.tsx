import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { CITY_FIELDS, hasCityNote, type CityNote, type CityNotes } from '../notes'
import { timeLabel } from '../plan'
import { photoPublicUrl } from '../places'
import { KINDS, MODE_LABEL, TAG_LABEL, countriesOf, dateRange, decodeView, duration, isEnd, picCaption, plural, sharePics, shortDate, sortItems, toSharedTrip, tripFacts, viewLink, VIEW_HASH, type SharedTrip as Data, type Trip } from '../trips'
import { bumpUsage, canUse } from '../usage'
import { Icon } from './Icon'
import { Backdrop, Journal, Story, cityPic, when, whenItem } from './Journal'
import { Loader, Logo } from './Logo'
import { Takeaways } from './Notes'
import { Sheet } from './Plan'
import { LegIcon, RouteMap } from './RouteMap'
import { KIND, LegRow, StopRow } from './Trips'

/** Makes a link that shows the trip to anyone, on a phone or a computer. */
export function ShareTripSheet({ trip, cityNotes, apiKey, onClose }: { trip: Trip; cityNotes: CityNotes; apiKey: string; onClose: () => void }) {
  const [url, setUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [withPics, setWithPics] = useState(true)
  // Reviews and takeaways are private: they go in the link only when switched on here.
  const [withNotes, setWithNotes] = useState(false)
  const pics = useRef<Record<string, string>>({})
  const written =
    trip.stops.some((s) => s.leg?.note || s.items.some((i) => !i.example && (i.tag || i.note)) || hasCityNote(cityNotes[s.city])) ||
    Object.values(trip.countries ?? {}).some(hasCityNote)
  const ownPhotos = trip.stops.some((s) => s.items.some((i) => i.photos?.length))
  useEffect(() => {
    let off = false
    ;(async () => {
      // Ask Google for an address the other person can load without a key; one photo request each.
      if (withPics && apiKey)
        await Promise.all(
          sharePics(trip)
            .filter((p) => !pics.current[p.key])
            .map(async (p) => {
              if (!canUse('photo')) return
              bumpUsage('photo')
              const u = await photoPublicUrl(p.name, apiKey, 800)
              if (u) pics.current[p.key] = u
            }),
        )
      const link = await viewLink(toSharedTrip(trip, cityNotes, withPics ? pics.current : {}, withNotes))
      if (!off) setUrl(link)
    })()
    return () => {
      off = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [withPics, withNotes])
  const change = (f: () => void) => {
    setUrl('')
    setCopied(false)
    f()
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      window.prompt('Copy this link', url)
    }
  }
  return (
    <Sheet title="Share trip" hint="Anyone with the link can view it on a phone or computer, without signing in. They can't change anything." onClose={onClose}>
      {typeof navigator.share === 'function' && (
        <button className="btn primary big" disabled={!url} onClick={() => navigator.share({ title: trip.title, url }).catch(() => {})}>
          {url ? 'Share link' : 'Preparing link…'}
        </button>
      )}
      <button className="btn big" disabled={!url} onClick={copy}>
        {copied ? 'Copied' : url ? 'Copy link' : 'Preparing link…'}
      </button>
      <label className="toggle">
        <input type="checkbox" checked={withPics} onChange={(e) => change(() => setWithPics(e.target.checked))} />
        Include photos
      </label>
      {written && (
        <label className="toggle">
          <input type="checkbox" checked={withNotes} onChange={(e) => change(() => setWithNotes(e.target.checked))} />
          Include my reviews, notes and takeaways
        </label>
      )}
      <p className="hint">
        The link shows the trip as it is now; share again after changes.
        {withPics && ' Photos make the link long. If an app won\'t send it, turn them off.'}
        {ownPhotos && ' Photos you added yourself are not included.'}
      </p>
    </Sheet>
  )
}

const Tips = ({ name, note }: { name?: string; note?: CityNote }) =>
  hasCityNote(note) ? (
    <div className="op-tips">
      {name && <strong>{name}</strong>}
      {CITY_FIELDS.filter((f) => note![f.key]).map((f) => (
        <p key={f.key}>
          <b className={f.key}>{f.label}</b>
          <span className="note-text">{note![f.key]}</span>
        </p>
      ))}
    </div>
  ) : null

/** The whole trip on one page, for a computer screen: the route on the left, a column per city. */
function OnePager({ data, facts, onCity }: { data: Data; facts: string; onCity: (id: string) => void }) {
  const { trip, notes } = data
  const { stops } = trip
  const cities = stops.filter((_, i) => !isEnd(stops, i))
  const legs = stops.flatMap((s, i) => (i > 0 && s.leg ? [{ s, leg: s.leg, from: stops[i - 1].city }] : []))
  const countries = countriesOf(trip).filter((c) => hasCityNote(trip.countries?.[c]))
  return (
    <div className="op">
      <div className="op-in">
        <header className="op-top">
          <h1>{trip.title}</h1>
          <span>{facts}</span>
        </header>
        <aside className="op-side">
          <RouteMap stops={stops} onStop={(id) => cities.some((c) => c.id === id) && onCity(id)} />
          {legs.length > 0 && (
            <section>
              <h2 className="op-h">Getting around</h2>
              <ul className="op-legs">
                {legs.map(({ s, leg, from }) => (
                  <li key={s.id}>
                    <LegIcon mode={leg.mode} size={16} />
                    <span>
                      {from} to {s.city}
                    </span>
                    <em>{duration(leg.mins)}</em>
                    <small>{[shortDate(s.from), leg.name || (leg.mode && MODE_LABEL[leg.mode]), [timeLabel(leg.dep), timeLabel(leg.arr)].filter(Boolean).join(' – ')].filter(Boolean).join(' · ')}</small>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {countries.length > 0 && (
            <section>
              <h2 className="op-h">Takeaways</h2>
              {countries.map((c) => (
                <Tips key={c} name={c} note={trip.countries![c]} />
              ))}
            </section>
          )}
        </aside>
        <main className="op-cities">
          {cities.map((s, i) => (
            <section key={s.id} className="op-city">
              <button className="op-hero" onClick={() => onCity(s.id)}>
                <Backdrop pic={cityPic(s, notes)} tone={i} apiKey="" />
                <span className="op-num">{i + 1}</span>
                <span className="op-hero-text">
                  <b>{s.city}</b>
                  <small>{when(s)}</small>
                </span>
              </button>
              {KINDS.map((k) => {
                const list = sortItems(s.items).filter((x) => x.kind === k)
                if (!list.length) return null
                return (
                  <div key={k} className="op-kind">
                    <Icon name={KIND[k].icon} size={16} />
                    <ul aria-label={KIND[k].head}>
                      {list.map((x) => (
                        <li key={x.id}>
                          <button className={`op-item ${x.pub ? '' : 'plain'}`} onClick={() => onCity(s.id)}>
                            <span>
                              <b>{x.name}</b>
                              <small>
                                {whenItem(x)}
                                {x.tag && whenItem(x) && ' · '}
                                {x.tag && <span className={x.tag}>{TAG_LABEL[x.tag]}</span>}
                              </small>
                              {x.note && <small className="op-note">{x.note}</small>}
                            </span>
                            {x.pub && (
                              <span className="op-pic" title={picCaption(x, s) || undefined}>
                                <Backdrop pic={{ url: x.pub }} tone={i} apiKey="" />
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
              <Tips note={notes[s.city]} />
            </section>
          ))}
        </main>
      </div>
    </div>
  )
}

const WIDE = '(min-width: 900px)'
const useWide = () =>
  useSyncExternalStore(
    (on) => {
      const m = matchMedia(WIDE)
      m.addEventListener('change', on)
      return () => m.removeEventListener('change', on)
    },
    () => matchMedia(WIDE).matches,
  )

/** What someone sees when they open a shared trip. Everything comes from the link itself. */
export function SharedTrip() {
  const [data, setData] = useState<Data | null>(null)
  const [bad, setBad] = useState(false)
  const [view, setView] = useState<'summary' | 'journal'>('summary')
  const [folded, setFolded] = useState<string[]>([])
  const [story, setStory] = useState<string | null>(null)
  useEffect(() => {
    decodeView(location.hash.slice(VIEW_HASH.length))
      .then((d) => {
        document.title = d.trip.title
        setData(d)
      })
      .catch(() => setBad(true))
  }, [])
  const wide = useWide()
  const openApp = () => {
    history.replaceState(null, '', location.pathname)
    location.reload()
  }
  const trip = data?.trip
  const f = trip && tripFacts(trip)
  const countries = trip ? countriesOf(trip).filter((c) => hasCityNote(trip.countries?.[c])) : []
  const real = (id: string) => !!trip && !isEnd(trip.stops, trip.stops.findIndex((s) => s.id === id))
  const facts = f ? [dateRange(f.from, f.to), plural(f.cities, 'city', 'cities'), plural(f.nights, 'night'), f.flights ? plural(f.flights, 'flight') : ''].filter(Boolean).join(' · ') : ''
  const page = trip && data && story !== null && <Story key={story} trip={trip} start={story} cityNotes={data.notes} apiKey="" onClose={() => setStory(null)} />
  if (wide && data)
    return (
      <>
        <OnePager data={data} facts={facts} onCity={setStory} />
        {page}
      </>
    )
  let n = 0
  return (
    <div className="app shared shared-trip">
      <header className="top">
        <div>
          <div className="kicker">Shared trip</div>
          <h1 className="sp-title">{trip?.title ?? 'Trip'}</h1>
          {facts && <small className="hint">{facts}</small>}
        </div>
        <Logo size={44} />
      </header>
      <main className="main">
        {bad && <p className="empty">This link is incomplete. Ask for it to be sent again.</p>}
        {!trip && !bad && <Loader text="Opening trip…" />}
        {trip && data && (
          <>
            <RouteMap stops={trip.stops} onStop={(id) => real(id) && setStory(id)} />
            <div className="shared-trip-list">
              <div className="segmented" role="tablist">
                <button className={view === 'summary' ? 'on' : ''} onClick={() => setView('summary')}>
                  Summary
                </button>
                <button className={view === 'journal' ? 'on' : ''} onClick={() => setView('journal')}>
                  Journal
                </button>
              </div>
              {view === 'journal' ? (
                <Journal trip={trip} cityNotes={data.notes} apiKey="" showPhotos />
              ) : (
                <div className="trip-route">
                  {trip.stops.map((s, i) => {
                    const end = isEnd(trip.stops, i)
                    if (!end) n++
                    return (
                      <div key={s.id}>
                        {i > 0 && <LegRow prev={trip.stops[i - 1]} stop={s} />}
                        <StopRow
                          stop={s}
                          n={end ? undefined : n}
                          folded={folded.includes(s.id)}
                          onFold={() => setFolded((all) => (all.includes(s.id) ? all.filter((x) => x !== s.id) : [...all, s.id]))}
                          onOpen={() => !end && setStory(s.id)}
                        />
                      </div>
                    )
                  })}
                </div>
              )}
              {countries.length > 0 && (
                <section className="trip-section">
                  <h3>Takeaways</h3>
                  {countries.map((c) => (
                    <Takeaways key={c} name={c} note={trip.countries![c]} />
                  ))}
                </section>
              )}
              <button className="link" onClick={openApp}>
                Open Japan Finder
              </button>
            </div>
          </>
        )}
      </main>
      {page}
    </div>
  )
}
