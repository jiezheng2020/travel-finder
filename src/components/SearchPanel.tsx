import { useState } from 'react'
import { AREAS, CITIES } from '../areas'
import type { Category, SearchMode } from '../types'

export interface SearchRequest {
  mode: SearchMode
  areaName?: string
  keyword: string
  radius: number
}

const KEYWORDS: Record<Category, string[]> = {
  food: ['Ramen', 'Sushi', 'Yakiniku', 'Izakaya', 'Tonkatsu', 'Udon', 'Yakitori', 'Okonomiyaki', 'Soba'],
  cafe: ['Coffee', 'Bakery', 'Dessert', 'Matcha', 'Parfait', 'Pancakes', 'Kakigori', 'Kissaten'],
  shopping: ['Vintage', 'Streetwear', 'Sneakers', 'Department store', 'Uniqlo', 'Designer', 'Thrift'],
}

const RADII = [
  { label: '500 m', value: 500 },
  { label: '1 km', value: 1000 },
  { label: '2 km', value: 2000 },
  { label: '5 km', value: 5000 },
]

interface Props {
  category: Category
  loading: boolean
  onSearch: (r: SearchRequest) => void
  initial: SearchRequest
}

export function SearchPanel({ category, loading, onSearch, initial }: Props) {
  const [mode, setMode] = useState<SearchMode>(initial.mode)
  const [area, setArea] = useState(initial.areaName ?? '')
  const [keyword, setKeyword] = useState(initial.keyword)
  const [radius, setRadius] = useState(initial.radius)
  const [city, setCity] = useState<string>(
    () => AREAS.find((a) => `${a.name}, ${a.city}` === initial.areaName)?.city ?? CITIES[0],
  )

  const go = (over: Partial<SearchRequest> = {}) => {
    const req = { mode, areaName: area || undefined, keyword, radius, ...over }
    if (req.mode === 'area' && !req.areaName) return
    onSearch(req)
  }

  return (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault()
        go()
      }}
    >
      <div className="segmented" role="tablist">
        <button
          type="button"
          className={mode === 'nearby' ? 'on' : ''}
          onClick={() => setMode('nearby')}
        >
          Near me
        </button>
        <button type="button" className={mode === 'area' ? 'on' : ''} onClick={() => setMode('area')}>
          By area
        </button>
      </div>

      {mode === 'area' ? (
        <>
          <input
            className="input"
            placeholder="Area, e.g. Shinjuku or Nakameguro"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            enterKeyHint="search"
          />
          <div className="city-tabs">
            {CITIES.map((c) => (
              <button type="button" key={c} className={city === c ? 'on' : ''} onClick={() => setCity(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="chips wrap">
            {AREAS.filter((a) => a.city === city).map((a) => {
              const full = `${a.name}, ${a.city}`
              return (
                <button
                  type="button"
                  key={full}
                  className={`chip ${area === full ? 'on' : ''}`}
                  onClick={() => {
                    setArea(full)
                    go({ areaName: full, mode: 'area' })
                  }}
                >
                  {a.name}
                </button>
              )
            })}
          </div>
        </>
      ) : (
        <div className="chips">
          {RADII.map((r) => (
            <button
              type="button"
              key={r.value}
              className={`chip ${radius === r.value ? 'on' : ''}`}
              onClick={() => setRadius(r.value)}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}

      <div className="row">
        <input
          className="input"
          placeholder={
            category === 'food'
              ? 'Any food (e.g. ramen)'
              : category === 'cafe'
                ? 'Any café or sweet (e.g. matcha)'
                : 'Any style (e.g. vintage)'
          }
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          enterKeyHint="search"
        />
        <button className="btn primary" type="submit" disabled={loading}>
          {loading ? '…' : 'Search'}
        </button>
      </div>
      <div className="chips">
        {KEYWORDS[category].map((k) => (
          <button
            type="button"
            key={k}
            className={`chip ${keyword === k ? 'on' : ''}`}
            onClick={() => {
              const next = keyword === k ? '' : k
              setKeyword(next)
              go({ keyword: next })
            }}
          >
            {k}
          </button>
        ))}
      </div>
    </form>
  )
}
