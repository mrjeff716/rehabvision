// =============================================================================
// RegionMap.jsx — Lebanon, region by region, on the Physiotherapists page.
// Picking a region (on the map, in the list next to it, or in the dropdown on a
// phone) filters the page; picking it again shows every region. The list and the
// dropdown are the keyboard and screen-reader way in: the drawing is for the eyes.
//   counts -> { beirut: 3, … } physios who match the other filters, or null while
//             unknown (then no numbers are shown)
// =============================================================================

import { useState } from 'react'
import { useLang } from '../../i18n/AppLanguage'
import { REGIONS } from '../../billing/pricing'
import { MAP_HEIGHT, MAP_REGIONS, MAP_WIDTH } from './lebanonMap'

const IDS = Object.keys(REGIONS)
const BEIRUT = [38, 176] // Beirut is too small to tap: its number sits in the sea, tied to it by a line

export default function RegionMap({ region, counts, onPick }) {
  const { t } = useLang()
  const [over, setOver] = useState('')
  const pick = (id) => onPick(id === region ? '' : id)
  const total = counts && IDS.reduce((sum, id) => sum + (counts[id] ?? 0), 0)
  const label = (id) => (counts ? `${t.regions[id]} (${counts[id] ?? 0})` : t.regions[id])
  // The outline of the picked region is drawn last, or its neighbours cover it
  const order = [...IDS].sort((a, b) => (a === region) - (b === region))
  const events = (id) => ({ onClick: () => pick(id), onPointerEnter: () => setOver(id), onPointerLeave: () => setOver('') })

  const row = (id, name, n) => (
    <li key={id || 'all'}>
      <button type="button" aria-pressed={region === id} onClick={() => (id ? pick(id) : onPick(''))}
        onPointerEnter={() => setOver(id)} onPointerLeave={() => setOver('')}
        className={`flex min-h-[2.75rem] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-start text-sm font-semibold transition-colors ${
          region === id ? 'bg-accent text-white' : over && over === id ? 'bg-accent-tint text-ink' : 'text-ink hover:bg-accent-tint'}`}>
        <span>{name}</span>
        {n != null && (
          <span className={`tabular-nums ${region === id ? 'text-white' : 'text-muted'}`}>
            <span aria-hidden>{n}</span><span className="sr-only">{t.dirResults(n)}</span>
          </span>
        )}
      </button>
    </li>
  )

  return (
    <section aria-labelledby="map-title" className="panel grid items-center gap-5 sm:grid-cols-2 sm:gap-8">
      <div className="flex flex-col gap-4 sm:order-2">
        <div className="flex flex-col gap-1">
          <h3 id="map-title" className="text-lg font-semibold text-ink">{t.dirMapTitle}</h3>
          <p className="text-sm text-muted">{t.dirPickRegion}</p>
        </div>
        <label className="field-label sm:hidden">
          {t.dirRegion}
          <select className="field-sm" value={region} onChange={(e) => onPick(e.target.value)}>
            <option value="">{t.dirAnyRegion}</option>
            {IDS.map((id) => <option key={id} value={id}>{label(id)}</option>)}
          </select>
        </label>
        <ul className="hidden gap-1 sm:grid lg:grid-cols-2">
          {row('', t.dirAnyRegion, total)}
          {IDS.map((id) => row(id, t.regions[id], counts ? counts[id] ?? 0 : null))}
        </ul>
      </div>

      <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden className="mx-auto h-auto w-full max-w-[17rem] select-none sm:max-w-[22rem]">
        {order.map((id) => (
          <path key={id} d={MAP_REGIONS[id].d} data-region={id} strokeLinejoin="round" {...events(id)}
            className={`cursor-pointer transition-colors ${region === id ? 'fill-accent stroke-accent-hover' : `stroke-white ${over === id ? 'fill-accent/60' : 'fill-accent-soft'}`}`}
            strokeWidth={1.5}>
            <title>{label(id)}</title>
          </path>
        ))}
        <line x1={BEIRUT[0]} y1={BEIRUT[1]} x2={MAP_REGIONS.beirut.at[0]} y2={MAP_REGIONS.beirut.at[1]} className="pointer-events-none stroke-accent-hover" strokeWidth={1.25} />
        {IDS.map((id) => {
          const [x, y] = id === 'beirut' ? BEIRUT : MAP_REGIONS[id].at
          const n = counts?.[id] ?? 0
          const on = region === id
          if (id !== 'beirut' && !n) return null // empty regions stay quiet
          return (
            <g key={id} {...events(id)} className="cursor-pointer">
              <title>{label(id)}</title>
              {id === 'beirut' && <circle cx={x} cy={y} r={22} className="fill-transparent" />}
              <circle cx={x} cy={y} r={13} strokeWidth={1.5}
                className={on ? 'fill-white stroke-accent-hover' : id === 'beirut' && over === id ? 'fill-accent-soft stroke-accent' : 'fill-white stroke-accent'} />
              {counts && <text x={x} y={y} dy="0.35em" textAnchor="middle" className="fill-ink text-[13px] font-semibold">{n}</text>}
            </g>
          )
        })}
      </svg>
    </section>
  )
}
