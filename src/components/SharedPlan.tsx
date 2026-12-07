import { useEffect, useState } from 'react'
import { SHARE_HASH, SLOTS, SLOT_LABEL, dayLabel, decodeShared, sharedPhoto, type SharedItem, type SharedPlan as Data } from '../plan'
import { Loader, Logo } from './Logo'

const mapsUrl = (i: SharedItem) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: i.n, query_place_id: i.i }).toString()}`

const tabelogUrl = (i: SharedItem) => {
  if (i.t) return i.t
  const name = (i.j ?? i.n).replace(/[【（(\[][^】）)\]]*[】）)\]]/g, ' ').replace(/\s+/g, ' ').trim()
  return `https://tabelog.com/en/rstLst/?${new URLSearchParams({ vs: '1', sk: name, sw: name }).toString()}`
}

/**
 * What someone sees when they open a shared plan link. Everything shown comes
 * from the link itself: no sign-in, no API key, nothing to change.
 */
export function SharedPlan() {
  const [data, setData] = useState<Data | null>(null)
  const [bad, setBad] = useState(false)
  useEffect(() => {
    decodeShared(location.hash.slice(SHARE_HASH.length))
      .then(setData)
      .catch(() => setBad(true))
  }, [])
  const openApp = () => {
    history.replaceState(null, '', location.pathname)
    location.reload()
  }
  return (
    <div className="app shared">
      <header className="top">
        <div>
          <div className="kicker">Shared plan</div>
          <h1>Where to eat</h1>
        </div>
        <Logo size={44} />
      </header>
      <main>
        {bad && <p className="empty">This link is incomplete. Ask for it to be sent again.</p>}
        {!data && !bad && <Loader text="Opening plan…" />}
        {data?.d.map((day) => (
          <section key={day.date} className="day">
            <header>
              <h3>{dayLabel(day.date, true)}</h3>
              {day.city && <span className="hint">{day.city}</span>}
            </header>
            {day.items.length === 0 && <p className="hint">Nothing planned yet.</p>}
            {SLOTS.map((slot) => {
              const here = day.items.filter((i) => i.s === slot)
              if (here.length === 0) return null
              return (
                <div key={slot} className={`slot shared-slot ${slot === 'alt' ? 'alt' : ''}`}>
                  <span className="slot-name">{SLOT_LABEL[slot]}</span>
                  {here.map((i) => (
                    <div key={i.i} className="shared-item">
                      {i.p && (
                        <img
                          className="shared-photo"
                          src={sharedPhoto(i.p)}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => (e.currentTarget.style.display = 'none')}
                        />
                      )}
                      <b>{i.n}</b>
                      {i.a && <small>{i.a}</small>}
                      {i.o && <div className="note">{i.o}</div>}
                      <div className="actions">
                        <a className="btn small" href={mapsUrl(i)} target="_blank" rel="noreferrer">
                          Google Maps
                        </a>
                        <a className="btn small tabelog" href={tabelogUrl(i)} target="_blank" rel="noreferrer">
                          {i.t ? 'Tabelog' : 'Search Tabelog'}
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )
            })}
          </section>
        ))}
        <button className="link" onClick={openApp}>
          Open Japan Finder
        </button>
      </main>
    </div>
  )
}
