import { useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CITIES, cityOf } from '../areas'
import { tabelogUrl } from '../links'
import {
  MEALS,
  PlanContext,
  SLOTS,
  SLOT_LABEL,
  addToDay,
  dayLabel,
  daysOf,
  encodeShared,
  removeFromDay,
  reservedLabel,
  setReservation,
  shareLink,
  slotOf,
  toShared,
  tripDays,
  type Plan,
  type SharedPlan,
  type Slot,
} from '../plan'
import type { Place } from '../types'
import { Directions } from './Directions'
import { Icon } from './Icon'
import { photoPublicUrl } from '../places'
import { bumpUsage, canUse } from '../usage'
import { Photo, Thumb } from './Photo'
import { japaneseName } from './Share'
import { NoteBox, NoteButton } from './Notes'
import { hasCityNote, NotesContext, type PlaceNotes } from '../notes'

type SetPlan = (f: (p: Plan) => Plan) => void

export function Sheet({ title, hint, onClose, children }: { title: string; hint?: string; onClose: () => void; children: React.ReactNode }) {
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {hint && <p className="hint">{hint}</p>}
        {children}
        <button className="link" onClick={onClose}>
          Close
        </button>
      </div>
    </div>,
    document.body,
  )
}

/** Trip dates: asked once, editable later. */
function Dates({ plan, setPlan, onDone }: { plan: Plan; setPlan: SetPlan; onDone?: () => void }) {
  const [start, setStart] = useState(plan.start)
  const [end, setEnd] = useState(plan.end)
  const ok = !!start && !!end && end >= start
  return (
    <div className="plan-dates">
      <label className="label">
        First day
        <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      </label>
      <label className="label">
        Last day
        <input className="input" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
      </label>
      {start && end && end < start && <p className="error">The last day is before the first.</p>}
      <button
        className="btn primary big"
        disabled={!ok}
        onClick={() => {
          setPlan((p) => ({ ...p, start, end }))
          onDone?.()
        }}
      >
        Save trip dates
      </button>
    </div>
  )
}

/** Calendar button on a place card. Shops are not planned into days. */
export function PlanButton({ place, className = 'fav' }: { place: Place; className?: string }) {
  const ctx = useContext(PlanContext)
  if (!ctx || place.category === 'shopping') return null
  const on = daysOf(ctx.plan, place.id).length > 0
  return (
    <button
      className={`${className} plan-btn ${on ? 'on' : ''}`}
      onClick={() => ctx.openAdd(place)}
      aria-label={`Add ${place.name} to a day`}
      title="Add to day"
    >
      <Icon name="calendar" size={16} />
    </button>
  )
}

/** Sheet opened from a card: pick a day, then a meal (or Alternatives). */
export function AddToDay({ place, plan, setPlan, onClose }: { place: Place; plan: Plan; setPlan: SetPlan; onClose: () => void }) {
  const days = tripDays(plan)
  const city = cityOf(place.location)
  const on = daysOf(plan, place.id)
  const [picked, setDate] = useState<string>()
  // Start on the first day already in this place's city.
  const date = picked ?? days.find((d) => plan.days[d]?.city === city && !on.some((o) => o.date === d)) ?? days[0]
  const current = on.find((o) => o.date === date)?.slot
  if (days.length === 0)
    return (
      <Sheet title="Trip dates" hint="Set your trip dates once, then add places to each day." onClose={onClose}>
        <Dates plan={plan} setPlan={setPlan} />
      </Sheet>
    )
  return (
    <Sheet title="Add to day" hint={place.name} onClose={onClose}>
      <div className="chips wrap">
        {days.map((d) => {
          const c = plan.days[d]?.city
          return (
            <button key={d} className={`chip day-chip ${d === date ? 'on' : ''}`} onClick={() => setDate(d)}>
              {dayLabel(d)}
              {c && <small>{c}</small>}
              {on.some((o) => o.date === d) && <Icon name="check" size={12} />}
            </button>
          )
        })}
      </div>
      <div className="slot-grid">
        {SLOTS.map((s) => (
          <button
            key={s}
            className={`btn ${current === s ? 'primary' : ''} ${s === 'alt' ? 'wide' : ''}`}
            onClick={() => {
              setPlan((p) => addToDay(p, date, place.id, s, (CITIES as readonly string[]).includes(city) ? city : undefined))
              onClose()
            }}
          >
            {s === 'alt' ? 'Alternative' : SLOT_LABEL[s]}
          </button>
        ))}
      </div>
      {current && (
        <button className="link" onClick={() => setPlan((p) => removeFromDay(p, date, place.id))}>
          Remove from {dayLabel(date)}
        </button>
      )}
    </Sheet>
  )
}

/**
 * Builds a read-only link and hands it to the phone's share sheet. `places` are
 * the places the link will show; `make` turns the looked-up Japanese names and
 * picture addresses into the data that goes in the link.
 */
export function ShareSheet({
  title,
  places,
  make,
  defaultPics,
  apiKey,
  onClose,
}: {
  title: string
  places: Place[]
  make: (jaNames: Record<string, string>, photos: Record<string, string[]>, notes?: PlaceNotes) => SharedPlan
  defaultPics: number
  apiKey?: string
  onClose: () => void
}) {
  const [url, setUrl] = useState('')
  const [pics, setPics] = useState(defaultPics)
  // Notes are private: they go in the link only when switched on here.
  const [withNotes, setWithNotes] = useState(false)
  const notesCtx = useContext(NotesContext)
  const anyNotes = !!notesCtx && places.some((p) => notesCtx.notes[p.id])
  const photoCache = useRef<Record<string, string[]>>({})
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    let off = false
    ;(async () => {
      // Tabelog's search wants Japanese names; look up the ones not known yet.
      const names: Record<string, string> = {}
      await Promise.all(
        places
          .filter((p) => p.category !== 'shopping' && !p.tabelogUrl)
          .map(async (p) => {
            const ja = await japaneseName(p)
            if (ja !== p.name) names[p.id] = ja
          }),
      )
      // Pictures: ask Google for an address the other person can load without a key.
      const photos = photoCache.current
      if (pics && apiKey)
        await Promise.all(
          places.map(async (p) => {
            const list = (p.photoNames ?? (p.photoName ? [p.photoName] : [])).slice(0, pics)
            const have = (photos[p.id] ??= [])
            // Only fetch the ones not fetched yet; each is one photo request.
            for (let i = have.length; i < list.length && canUse('photo'); i++) {
              bumpUsage('photo')
              const u = await photoPublicUrl(list[i], apiKey)
              if (!u) break
              have.push(u)
            }
          }),
        )
      const chosen = Object.fromEntries(Object.entries(photos).map(([id, list]) => [id, list.slice(0, pics)]))
      const link = shareLink(await encodeShared(make(names, pics ? chosen : {}, withNotes ? notesCtx?.notes : undefined)))
      if (!off) setUrl(link)
    })()
    return () => {
      off = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pics, withNotes])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      window.prompt('Copy this link', url)
    }
  }
  return (
    <Sheet title="Share" hint={`${title}. Anyone with the link can view it. They can't change anything, and they don't need the app set up.`} onClose={onClose}>
      {typeof navigator.share === 'function' && (
        <button className="btn primary big" disabled={!url} onClick={() => navigator.share({ title, url }).catch(() => {})}>
          {url ? 'Share link' : 'Preparing link…'}
        </button>
      )}
      <button className="btn big" disabled={!url} onClick={copy}>
        {copied ? 'Copied' : url ? 'Copy link' : 'Preparing link…'}
      </button>
      <label className="label">Pictures per place</label>
      <div className="chips">
        {[0, 1, 3, 5].map((n) => (
          <button
            key={n}
            className={`chip ${pics === n ? 'on' : ''}`}
            onClick={() => {
              if (n === pics) return
              setUrl('')
              setCopied(false)
              setPics(n)
            }}
          >
            {n === 0 ? 'None' : n}
          </button>
        ))}
      </div>
      <p className="hint">More pictures make a longer link. If an app won't send it, pick fewer.</p>
      {anyNotes && (
        <label className="toggle">
          <input
            type="checkbox"
            checked={withNotes}
            onChange={(e) => {
              setUrl('')
              setCopied(false)
              setWithNotes(e.target.checked)
            }}
          />
          Include my notes
        </label>
      )}
    </Sheet>
  )
}

interface Props {
  plan: Plan
  setPlan: SetPlan
  saved: Place[]
  onShowOnMap: (p: Place) => void
  apiKey?: string
}

/** The Plan view inside Saved: one block per trip day, with meal slots and alternatives. */
export function PlanView({ plan, setPlan, saved, onShowOnMap, apiKey }: Props) {
  const days = tripDays(plan)
  const byId = new Map(saved.map((p) => [p.id, p]))
  const notesCtx = useContext(NotesContext)
  const [editDates, setEditDates] = useState(false)
  const [picking, setPicking] = useState<{ date: string; slot: Slot } | null>(null)
  const [pickAll, setPickAll] = useState(false)
  const [open, setOpen] = useState<{ date: string; id: string } | null>(null)
  const [sharing, setSharing] = useState<{ dates: string[]; title: string } | null>(null)

  if (days.length === 0)
    return (
      <div className="plan-empty">
        <p className="hint">Set your trip dates, then pencil in where to eat each day: a pick for each meal and a list of alternatives.</p>
        <Dates plan={plan} setPlan={setPlan} />
      </div>
    )

  const range = `${dayLabel(days[0])} to ${dayLabel(days[days.length - 1])}`
  const openItem = open && byId.get(open.id)
  const openEntry = open ? plan.days[open.date]?.items.find((i) => i.id === open.id) : undefined
  const openRaw = openEntry?.slot
  const openSlot = openRaw ? slotOf(openRaw) : undefined
  const pickDay = picking && plan.days[picking.date]
  const eats = saved.filter((p) => p.category !== 'shopping')
  const pickList = picking
    ? eats.filter((p) => pickAll || !pickDay?.city || cityOf(p.location) === pickDay.city)
    : []

  return (
    <div className="plan">
      <div className="plan-top">
        <span className="hint">{range}</span>
        <button className="link" onClick={() => setEditDates(true)}>
          Edit dates
        </button>
        <button className="btn small" onClick={() => setSharing({ dates: days, title: range })}>
          Share plan
        </button>
      </div>
      {days.map((date) => {
        const day = plan.days[date] ?? { items: [] }
        const items = day.items.filter((i) => byId.has(i.id))
        return (
          <section key={date} className="day">
            <header>
              <h3>{dayLabel(date)}</h3>
              <select
                className="day-city"
                aria-label="City"
                value={day.city ?? ''}
                onChange={(e) =>
                  setPlan((p) => ({ ...p, days: { ...p.days, [date]: { ...day, city: e.target.value || undefined } } }))
                }
              >
                <option value="">City</option>
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <button
                className="fav"
                disabled={items.length === 0}
                aria-label={`Share ${dayLabel(date)}`}
                onClick={() => setSharing({ dates: [date], title: dayLabel(date, true) })}
              >
                <Icon name="share" size={15} />
              </button>
            </header>
            {day.city && notesCtx && hasCityNote(notesCtx.cityNotes[day.city]) && (
              <button className="link day-note" onClick={() => notesCtx.openCity(day.city!)}>
                Your {day.city} notes ›
              </button>
            )}
            {SLOTS.map((slot) => {
              const here = items.filter((i) => slotOf(i.slot) === slot)
              return (
                <div key={slot} className={`slot ${slot === 'alt' ? 'alt' : ''}`}>
                  <span className="slot-name">{SLOT_LABEL[slot]}</span>
                  <div className="slot-items">
                    {here.map((i) => {
                      const p = byId.get(i.id)!
                      return (
                        <button key={i.id} className="plan-item with-thumb" onClick={() => setOpen({ date, id: i.id })}>
                          <Thumb placeId={p.id} photoName={p.photoNames?.[0] ?? p.photoName} apiKey={apiKey} />
                          <span>
                            <b>{p.name}</b>
                            <small>{[p.typeLabel, p.rating?.toFixed(1)].filter(Boolean).join(' · ')}</small>
                            {i.reserved && <small className="reserved">{reservedLabel(i.time)}</small>}
                          </span>
                        </button>
                      )
                    })}
                    {here.length === 0 && MEALS.includes(slot) && <span className="slot-none">Nothing yet</span>}
                  </div>
                  <button
                    className="fav add"
                    aria-label={`Add to ${SLOT_LABEL[slot]}, ${dayLabel(date)}`}
                    onClick={() => {
                      setPickAll(false)
                      setPicking({ date, slot })
                    }}
                  >
                    <Icon name="plus" size={15} />
                  </button>
                </div>
              )
            })}
          </section>
        )
      })}

      {editDates && (
        <Sheet title="Trip dates" onClose={() => setEditDates(false)}>
          <Dates plan={plan} setPlan={setPlan} onDone={() => setEditDates(false)} />
        </Sheet>
      )}

      {picking && (
        <Sheet title={`${SLOT_LABEL[picking.slot]}, ${dayLabel(picking.date)}`} hint="Pick from your saved restaurants and cafés." onClose={() => setPicking(null)}>
          {pickList.map((p) => {
            const raw = pickDay?.items.find((i) => i.id === p.id)?.slot
            const at = raw && slotOf(raw)
            return (
              <button
                key={p.id}
                className="plan-item pick"
                onClick={() => {
                  const c = cityOf(p.location)
                  setPlan((pl) => addToDay(pl, picking.date, p.id, picking.slot, (CITIES as readonly string[]).includes(c) ? c : undefined))
                  setPicking(null)
                }}
              >
                <b>{p.name}</b>
                <small>
                  {[p.typeLabel, p.rating?.toFixed(1), cityOf(p.location), at && `now in ${SLOT_LABEL[at]}`].filter(Boolean).join(' · ')}
                </small>
              </button>
            )
          })}
          {pickList.length === 0 && (
            <p className="hint">
              {eats.length === 0 ? 'Nothing saved yet. Tap the heart on a restaurant or café first.' : `Nothing saved in ${pickDay?.city} yet.`}
            </p>
          )}
          {!pickAll && pickDay?.city && pickList.length < eats.length && (
            <button className="link" onClick={() => setPickAll(true)}>
              Show saved places from every city
            </button>
          )}
        </Sheet>
      )}

      {open && openItem && (
        <Sheet title={openItem.name} hint={[dayLabel(open.date), openItem.address].filter(Boolean).join(' · ')} onClose={() => setOpen(null)}>
          {apiKey && (openItem.photoNames?.length || openItem.photoName) && (
            // Swipe through the photos; tapping one opens it full screen.
            <div className="plan-photos">
              <Photo key={openItem.id} placeId={openItem.id} photoNames={openItem.photoNames ?? [openItem.photoName!]} apiKey={apiKey} auto />
            </div>
          )}
          <NoteBox note={notesCtx?.notes[openItem.id]} onClick={notesCtx ? () => notesCtx.openNote(openItem) : undefined} />
          <div className="actions">
            <NoteButton place={openItem} className="btn with-icon" withLabel />
            <a className="btn tabelog" href={tabelogUrl(openItem)} target="_blank" rel="noreferrer">
              Tabelog
            </a>
            <Directions place={openItem} />
            <button
              className="btn"
              onClick={() => {
                setOpen(null)
                onShowOnMap(openItem)
              }}
            >
              Map
            </button>
          </div>
          <label className="toggle">
            <input
              type="checkbox"
              checked={!!openEntry?.reserved}
              onChange={(e) => setPlan((p) => setReservation(p, open.date, open.id, e.target.checked, openEntry?.time))}
            />
            Reserved
          </label>
          {openEntry?.reserved && (
            <label className="label reserve-time">
              Time
              <input
                className="input"
                type="time"
                value={openEntry.time ?? ''}
                onChange={(e) => setPlan((p) => setReservation(p, open.date, open.id, true, e.target.value || undefined))}
              />
            </label>
          )}
          <label className="label">Move to</label>
          <div className="chips wrap">
            {SLOTS.map((s) => (
              <button
                key={s}
                className={`chip ${openSlot === s ? 'on' : ''}`}
                onClick={() => {
                  setPlan((p) => addToDay(p, open.date, open.id, s))
                  setOpen(null)
                }}
              >
                {SLOT_LABEL[s]}
              </button>
            ))}
          </div>
          <button
            className="btn"
            onClick={() => {
              setPlan((p) => removeFromDay(p, open.date, open.id))
              setOpen(null)
            }}
          >
            Remove from this day
          </button>
        </Sheet>
      )}

      {sharing && (
        <ShareSheet
          title={`Japan plan: ${sharing.title}`}
          places={saved.filter((p) => sharing.dates.some((d) => plan.days[d]?.items.some((i) => i.id === p.id)))}
          make={(names, photos, notes) => toShared(plan, sharing.dates, saved, names, photos, notes)}
          // A whole trip with several pictures per place makes a very long link, so it starts at one each.
          defaultPics={sharing.dates.length > 1 ? 1 : 3}
          apiKey={apiKey}
          onClose={() => setSharing(null)}
        />
      )}
    </div>
  )
}
