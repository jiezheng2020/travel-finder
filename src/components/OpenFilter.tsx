import { useState } from 'react'
import { createPortal } from 'react-dom'
import { clock, DAY_NAMES, openLabel, type OpenWhen } from '../hours'

const TIMES = [7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 21, 22, 23].map((h) => h * 60)

/** The "Open" chip: tap to pick Now, or a day and time. */
export function OpenFilter({
  value,
  onChange,
  className = 'chip open-chip',
  short,
}: {
  value: OpenWhen | null
  onChange: (v: OpenWhen | null) => void
  className?: string
  /** Map chip, where room is short: "Open", or just the time ("Fri 10am") */
  short?: boolean
}) {
  const [open, setOpen] = useState(false)
  const today = new Date().getDay()
  const at = value && value !== 'now' ? value : null
  const [day, setDay] = useState(at?.day ?? today)
  const pickTime = (min: number) => {
    onChange({ day, min })
    setOpen(false)
  }
  const pickDay = (d: number) => {
    setDay(d)
    // Already filtering by a time: keep it, on the new day.
    if (at) onChange({ day: d, min: at.min })
  }
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => (today + i) % 7)
  return (
    <>
      <button
        className={`${className} ${value ? 'on' : ''}`}
        onClick={() => {
          setDay(at?.day ?? today)
          setOpen(true)
        }}
        aria-pressed={!!value}
        title="Only places open at a time"
      >
        {short ? (value && value !== 'now' ? openLabel(value, today).replace('Open ', '') : 'Open') : openLabel(value, today)}
      </button>
      {open &&
        createPortal(
          <div className="sheet-backdrop" onClick={() => setOpen(false)}>
            <div className="sheet open-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Show places open">
              <h2>Show places open</h2>
              <button
                className={`btn big ${value === 'now' ? 'primary' : ''}`}
                onClick={() => {
                  onChange('now')
                  setOpen(false)
                }}
              >
                Right now
              </button>
              <div className="label">Or on</div>
              <div className="chips wrap">
                {days.map((d, i) => (
                  <button key={d} className={`chip ${day === d ? 'on' : ''}`} onClick={() => pickDay(d)}>
                    {i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAY_NAMES[d]}
                  </button>
                ))}
              </div>
              <div className="label">at</div>
              <div className="chips wrap">
                {TIMES.map((m) => (
                  <button key={m} className={`chip ${at && at.day === day && at.min === m ? 'on' : ''}`} onClick={() => pickTime(m)}>
                    {clock(m)}
                  </button>
                ))}
              </div>
              <label className="open-other">
                Other time
                <input
                  type="time"
                  step={900}
                  value={at && !TIMES.includes(at.min) ? `${String(Math.floor(at.min / 60)).padStart(2, '0')}:${String(at.min % 60).padStart(2, '0')}` : ''}
                  onChange={(e) => {
                    const [h, m] = e.target.value.split(':').map(Number)
                    if (!Number.isNaN(h) && !Number.isNaN(m)) onChange({ day, min: h * 60 + m })
                  }}
                />
              </label>
              <p className="hint">Uses each place's usual weekly hours from Google. Holidays may differ.</p>
              <div className="row">
                {value && (
                  <button
                    className="link"
                    onClick={() => {
                      onChange(null)
                      setOpen(false)
                    }}
                  >
                    Any time
                  </button>
                )}
                <button className="btn" onClick={() => setOpen(false)}>
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
