import { useEffect, useId, useState } from 'react'
import { duration, isEnd, type Mode, type Stop } from '../trips'
import type { LatLng } from '../types'
import { Icon } from './Icon'

/** Map units: longitude, and Mercator latitude in the same scale (down is positive). */
const mx = (l: LatLng) => l.lng
const my = (l: LatLng) => (-Math.log(Math.tan(Math.PI / 4 + (l.lat * Math.PI) / 360)) * 180) / Math.PI

const W = 350
const R = 12

interface Pt {
  x: number
  y: number
}

/** Coastlines load on their own, so the app doesn't carry them until a trip is opened. */
let landLoad: Promise<typeof import('../land')> | undefined
function useLand() {
  const [land, setLand] = useState<{ d: string; k: number }>()
  useEffect(() => {
    let off = false
    ;(landLoad ??= import('../land'))
      .then((m) => !off && setLand({ d: m.LAND, k: m.LAND_SCALE }))
      .catch(() => (landLoad = undefined))
    return () => {
      off = true
    }
  }, [])
  return land
}

export const LegIcon = ({ mode, size = 16 }: { mode?: Mode; size?: number }) => <Icon name={mode ?? 'dots'} size={size} />

/**
 * The trip as a drawn map: numbered cities joined by how you travelled.
 * Fitted to the cities you spent time in; a last city you only left for is
 * shown as an arrow off the edge.
 */
export function RouteMap({ stops, onStop, onLeg, small }: { stops: Stop[]; onStop?: (id: string) => void; onLeg?: (id: string) => void; small?: boolean }) {
  const land = useLand()
  const clip = useId()
  const placed = stops.map((s, i) => ({ s, i, end: isEnd(stops, i) })).filter((p) => p.s.loc)
  let core = placed.filter((p) => !p.end)
  if (core.length === 0) core = placed
  if (core.length === 0) return null

  const xs = core.map((p) => mx(p.s.loc!))
  const ys = core.map((p) => my(p.s.loc!))
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const maxH = small ? 170 : 380
  const minH = small ? 170 : 230
  const [padX, padY] = small ? [70, 26] : [82, 46]
  // At most 60 px per degree, so a single city still shows some country around it.
  const k = Math.min((W - 2 * padX) / Math.max(x1 - x0, 0.01), (maxH - 2 * padY) / Math.max(y1 - y0, 0.01), 60)
  // Extra room on the side the arrow to an off-map city leaves from.
  const off = small || core.length === placed.length ? undefined : placed.find((p) => p.end && !core.includes(p))
  const south = off ? my(off.s.loc!) > (y0 + y1) / 2 : false
  const room = off ? 50 : 0
  const H = Math.round(Math.min(maxH, Math.max(minH, (y1 - y0) * k + 2 * padY))) + room
  const ox = W / 2 - ((x0 + x1) / 2) * k
  const oy = (H - room) / 2 + (south ? 0 : room) - ((y0 + y1) / 2) * k
  const r = small ? 5 : R

  const at = new Map<string, Pt>()
  for (const p of placed) at.set(p.s.id, { x: mx(p.s.loc!) * k + ox, y: my(p.s.loc!) * k + oy })
  // Neighbouring cities would sit on top of each other: ease them apart.
  const gap = r * 2 + (small ? 1 : 10)
  for (let round = 0; round < 40; round++)
    for (let a = 0; a < core.length; a++)
      for (let b = a + 1; b < core.length; b++) {
        // The same city twice is one spot on the map.
        if (core[a].s.city === core[b].s.city) continue
        const p = at.get(core[a].s.id)!
        const q = at.get(core[b].s.id)!
        const d = Math.hypot(q.x - p.x, q.y - p.y)
        if (d >= gap) continue
        const [ux, uy] = d < 0.5 ? [0, 1] : [(q.x - p.x) / d, (q.y - p.y) / d]
        const push = (gap - d) / 2
        p.x -= ux * push
        p.y -= uy * push
        q.x += ux * push
        q.y += uy * push
      }

  /** Where the line towards an off-map city leaves the picture. */
  const edge = (from: Pt, to: Pt): Pt => {
    const m = 26
    const tx = to.x > from.x ? (W - m - from.x) / (to.x - from.x) : to.x < from.x ? (m - from.x) / (to.x - from.x) : Infinity
    const ty = to.y > from.y ? (H - m - from.y) / (to.y - from.y) : to.y < from.y ? (m - from.y) / (to.y - from.y) : Infinity
    const t = Math.min(1, Math.max(0, Math.min(tx, ty)))
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
  }
  const shown = (p: (typeof placed)[number]): Pt => {
    const pt = at.get(p.s.id)!
    if (!p.end || core.includes(p)) return pt
    const next = placed[p.i === 0 ? 1 : placed.length - 2]
    return next ? edge(at.get(next.s.id)!, pt) : pt
  }

  const legs = placed.slice(1).flatMap((p, n) => {
    const prev = placed[n]
    // A city between them is missing from the map, so this line would be wrong.
    if (p.i !== prev.i + 1) return []
    const a = shown(prev)
    const b = shown(p)
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < 1) return []
    const bend = p.s.leg?.mode === 'plane' ? Math.min(46, len * 0.2) : 0
    // Bow every flight to the same side of travel, so there and back don't overlap.
    const c = { x: (a.x + b.x) / 2 + ((b.y - a.y) / len) * bend * 2, y: (a.y + b.y) / 2 - ((b.x - a.x) / len) * bend * 2 }
    const mid = { x: (a.x + b.x) / 4 + c.x / 2, y: (a.y + b.y) / 4 + c.y / 2 }
    return [{ id: p.s.id, leg: p.s.leg, a, b, c, mid, len, out: p.end && !core.includes(p) }]
  })

  // City names: the first side that doesn't run into a pin, a line marker or another name.
  const boxes: { x: number; y: number; w: number; h: number }[] = [
    ...placed.map((p) => ({ x: shown(p).x - r, y: shown(p).y - r, w: 2 * r, h: 2 * r })),
    ...(small ? [] : legs.filter((l) => l.len > 70).map((l) => ({ x: l.mid.x - 32, y: l.mid.y - 12, w: 64, h: 24 }))),
  ]
  const hit = (b: (typeof boxes)[number]) =>
    (b.x < 4 || b.y < 4 || b.x + b.w > W - 4 || b.y + b.h > H - 4 ? 3 : 0) +
    boxes.filter((o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h).length
  const named = new Set<string>()
  const labels = placed.flatMap((p) => {
    if (named.has(p.s.city) || (small && p.end)) return []
    named.add(p.s.city)
    const c = shown(p)
    const w = p.s.city.length * (small ? 6.6 : 8.6) + 4
    const h = small ? 14 : 18
    // Centred names stay inside the picture.
    const mid = Math.min(W - 6 - w, Math.max(6, c.x - w / 2))
    const spots = [
      { x: c.x + r + 4, y: c.y - h / 2, w, h, anchor: 'start' as const },
      { x: c.x - r - 4 - w, y: c.y - h / 2, w, h, anchor: 'end' as const },
      { x: mid, y: c.y + r + 3, w, h, anchor: 'middle' as const },
      { x: mid, y: c.y - r - 3 - h, w, h, anchor: 'middle' as const },
    ]
    const best = spots.reduce((m, s) => (hit(s) < hit(m) ? s : m))
    boxes.push(best)
    const tx = best.anchor === 'start' ? best.x : best.anchor === 'end' ? best.x + w : best.x + w / 2
    return [{ id: p.s.id, city: p.s.city, x: tx, y: best.y + h * 0.76, anchor: best.anchor, end: p.end }]
  })

  let n = 0
  return (
    <svg className={`route-map ${small ? 'small' : ''}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Route: ${stops.map((s) => s.city).join(', ')}`}>
      <clipPath id={clip}>
        <rect width={W} height={H} rx="6" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect className="rm-sea" width={W} height={H} />
        {land && <path className="rm-land" d={land.d} transform={`translate(${ox} ${oy}) scale(${k / land.k})`} vectorEffect="non-scaling-stroke" />}
        {legs.map((l) => (
          <path key={l.id} className={`rm-leg ${l.leg?.mode ?? 'none'}`} d={`M${l.a.x} ${l.a.y}Q${l.c.x} ${l.c.y} ${l.b.x} ${l.b.y}`} />
        ))}
        {!small &&
          legs
            .filter((l) => l.len > 70)
            .map((l) => {
              const text = duration(l.leg?.mins)
              const w = text ? 30 + text.length * 6.4 : 26
              return (
                <g key={l.id} className="rm-tag" transform={`translate(${l.mid.x - w / 2} ${l.mid.y - 12})`} onClick={() => onLeg?.(l.id)}>
                  <rect width={w} height="24" rx="12" />
                  <g transform="translate(6 5)">
                    <LegIcon mode={l.leg?.mode} size={14} />
                  </g>
                  {text && (
                    <text x="24" y="16">
                      {text}
                    </text>
                  )}
                </g>
              )
            })}
        {placed.map((p) => {
          const c = shown(p)
          if (!p.end) n++
          return (
            <g key={p.s.id} className={`rm-pin ${p.end ? 'end' : ''}`} transform={`translate(${c.x} ${c.y})`} onClick={() => onStop?.(p.s.id)}>
              {!small && <circle r="20" fill="transparent" />}
              <circle className="rm-dot" r={p.end ? r * 0.55 : r} />
              {!small && !p.end && (
                <text y="4.5" textAnchor="middle">
                  {n}
                </text>
              )}
            </g>
          )
        })}
        {labels.map((l) => (
          <text key={l.id} className={`rm-name ${l.end ? 'end' : ''}`} x={l.x} y={l.y} textAnchor={l.anchor} onClick={() => onStop?.(l.id)}>
            {l.city}
          </text>
        ))}
      </g>
    </svg>
  )
}
