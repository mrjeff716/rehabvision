// =============================================================================
// RegionMap.jsx — Lebanon, region by region, on the Physiotherapists page.
// The map zooms (wheel, pinch, double click, + and −) and moves (drag). From afar
// each region shows how many physios it has; closer, each physio is a pin, and a
// pin opens a card with a link to the profile. Pins are spread over the region, not
// put on an address (mapPins.js), and the text under the map says so.
// Picking a region (on the map, in the list next to it, or in the dropdown on a
// phone) filters the page and zooms there. The list, the dropdown and the physio
// cards further down are the keyboard and screen-reader way in: the drawing is
// for the eyes.
//   counts  -> { beirut: 3, … } physios who match the other filters, or null while
//              unknown (then no numbers are shown)
//   physios -> the physios of all regions who match the other filters, or null while loading
// =============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Minus, Plus, Maximize, X } from 'lucide-react'
import { useLang } from '../../i18n/AppLanguage'
import { REGIONS } from '../../billing/pricing'
import { MAP_HEIGHT, MAP_REGIONS, MAP_WIDTH } from './lebanonMap'
import { HOME, MAX_ZOOM, clampView, pinsFor, viewOf, zoomAt } from './mapPins'
import { Avatar, RatingBadge, initialsOf, reducedMotion } from './parts'

const IDS = Object.keys(REGIONS)
const PINS_FROM = 1.6 // zoom from which single physios show
const SEA = [-42, -20] // Beirut is too small for its number: it sits in the sea, tied to it by a line

export default function RegionMap({ region, counts, physios, onPick }) {
  const { t } = useLang()
  const [over, setOver] = useState('')
  const [view, setView] = useState(() => (region ? viewOf(region) : HOME))
  const [open, setOpen] = useState(null) // the physio whose card is open
  const svgRef = useRef(null)
  const viewRef = useRef(view)
  viewRef.current = view

  // The pins stay while the next list loads
  const [known, setKnown] = useState(physios ?? [])
  if (physios && physios !== known) setKnown(physios)
  const byRegion = useMemo(() => Object.groupBy?.(known, (p) => p.region) ?? known.reduce((o, p) => ({ ...o, [p.region]: [...(o[p.region] ?? []), p] }), {}), [known])
  const shown = open && known.find((p) => p.publicId === open)

  // --- Moving the view ------------------------------------------------------------
  const anim = useRef(0)
  const jump = useCallback((next) => { cancelAnimationFrame(anim.current); setView((v) => (typeof next === 'function' ? next(v) : next)) }, [])
  const glide = useCallback((to) => {
    cancelAnimationFrame(anim.current)
    if (reducedMotion()) return setView(to)
    const from = viewRef.current, t0 = performance.now()
    const tick = (now) => {
      const s = Math.min(1, (now - t0) / 420), e = 1 - (1 - s) ** 3
      const k = from.k * (to.k / from.k) ** e // even steps feel even when multiplied
      // keep the fixed point of the two views still, so the zoom goes straight there
      const f = Math.abs(to.k - from.k) < 1e-6 ? e : (k - from.k) / (to.k - from.k)
      setView(s === 1 ? to : { k, x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f })
      if (s < 1) anim.current = requestAnimationFrame(tick)
    }
    anim.current = requestAnimationFrame(tick)
  }, [])
  useEffect(() => () => cancelAnimationFrame(anim.current), [])

  // The region can also change elsewhere on the page (list, dropdown, "clear filters")
  const lastRegion = useRef(region)
  useEffect(() => {
    if (lastRegion.current === region) return
    lastRegion.current = region
    setOpen(null)
    glide(region ? viewOf(region) : HOME)
  }, [region, glide])

  const at = (e) => { // screen -> map frame
    const r = svgRef.current.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * MAP_WIDTH, ((e.clientY - r.top) / r.height) * MAP_HEIGHT]
  }

  // React's wheel listener can't stop the page from scrolling. Zoomed all the way out,
  // scrolling down moves the page as usual.
  useEffect(() => {
    const svg = svgRef.current
    const onWheel = (e) => {
      if (e.deltaY > 0 && viewRef.current.k <= 1) return
      e.preventDefault()
      const step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      const [x, y] = at(e)
      jump((v) => zoomAt(v, Math.exp(-Math.max(-120, Math.min(120, step)) * (e.ctrlKey ? 0.01 : 0.0022)), x, y))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [jump])

  const fingers = useRef(new Map())
  const moved = useRef(false) // a drag must not end as a click on a region
  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (!fingers.current.size) moved.current = false
    fingers.current.set(e.pointerId, { p: at(e), from: [e.clientX, e.clientY] })
  }
  const onMove = (e) => {
    const f = fingers.current.get(e.pointerId)
    if (!f) return
    const now = at(e), before = f.p
    if (!moved.current && fingers.current.size < 2 && Math.hypot(e.clientX - f.from[0], e.clientY - f.from[1]) < 6) return
    if (!moved.current) {
      moved.current = true
      for (const id of fingers.current.keys()) { try { svgRef.current.setPointerCapture(id) } catch { /* already lifted */ } }
    }
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1].p
    f.p = now
    if (other) {
      const gap = (a) => Math.max(8, Math.hypot(a[0] - other[0], a[1] - other[1]))
      const mid = [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2]
      jump((v) => zoomAt(clampView({ ...v, x: v.x + (now[0] - before[0]) / 2, y: v.y + (now[1] - before[1]) / 2 }), gap(now) / gap(before), ...mid))
    } else jump((v) => clampView({ ...v, x: v.x + now[0] - before[0], y: v.y + now[1] - before[1] }))
  }
  const onUp = (e) => fingers.current.delete(e.pointerId)
  const onClickCapture = (e) => { if (moved.current) { e.stopPropagation(); moved.current = false } }

  // --- Picking --------------------------------------------------------------------
  const pick = (id) => onPick(id === region ? '' : id)
  const pickOnMap = (id) => {
    setOpen(null)
    if (id !== region) onPick(id)
    else if (view.k <= 1.01) onPick('')
    else glide(viewOf(id)) // already chosen: just come back to it
  }
  const total = counts && IDS.reduce((sum, id) => sum + (counts[id] ?? 0), 0)
  const label = (id) => (counts ? `${t.regions[id]} (${counts[id] ?? 0})` : t.regions[id])
  // The outline of the picked region is drawn last, or its neighbours cover it
  const order = [...IDS].sort((a, b) => (a === region) - (b === region))
  const hover = (id) => ({ onPointerEnter: () => setOver(id), onPointerLeave: () => setOver('') })

  const { k } = view
  const bubble = (key, x, y, n, props, title) => (
    <g key={key} transform={`translate(${x} ${y}) scale(${1 / k})`} className="cursor-pointer" {...props}>
      <title>{title}</title>
      <circle r={20} className="fill-transparent" />
      <circle r={13} strokeWidth={1.5} className="fill-white stroke-accent" />
      <text dy="0.35em" textAnchor="middle" className="fill-ink text-[13px] font-semibold">{n}</text>
    </g>
  )
  const marks = (id) => {
    const list = byRegion[id] ?? []
    const pins = k >= PINS_FROM ? pinsFor(id, list, k, counts?.[id]) : []
    const props = { onClick: () => pickOnMap(id), ...hover(id) }
    if (!pins.length || (pins[0].more && pins.length < 3)) {
      const n = counts?.[id] ?? 0
      if (!n) return null // empty regions stay quiet
      const [x, y] = MAP_REGIONS[id].at
      if (id !== 'beirut' || k > 6) return bubble(id, x, y, n, props, label(id))
      const [sx, sy] = [x + SEA[0] / k, y + SEA[1] / k]
      return (
        <g key={id}>
          <line x1={sx} y1={sy} x2={x} y2={y} className="pointer-events-none stroke-accent-hover" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
          {bubble(id, sx, sy, n, props, label(id))}
        </g>
      )
    }
    return pins.map(({ x, y, p, more }) => (more
      ? bubble(`${id}-more`, x, y, `+${more}`, { onClick: () => (k < MAX_ZOOM - 0.01 ? glide(zoomAt(view, 2.2, x * k + view.x, y * k + view.y)) : onPick(id)) }, t.dirResults(more))
      : (
        <g key={p.publicId} data-pin={p.publicId} transform={`translate(${x} ${y}) scale(${1 / k})`} className="cursor-pointer" onClick={() => setOpen(p.publicId)}>
          <title>{p.name}</title>
          <circle r={17} className="fill-transparent" />
          <circle r={14} strokeWidth={2.5} className={open === p.publicId ? 'fill-ink stroke-white' : p.featured ? 'fill-accent-hover stroke-amber' : 'fill-accent-hover stroke-white'} />
          <text dy="0.35em" textAnchor="middle" className="fill-white text-[11px] font-semibold">{initialsOf(p.name)}</text>
        </g>
      )))
  }

  const row = (id, name, n) => (
    <li key={id || 'all'}>
      <button type="button" aria-pressed={region === id} onClick={() => (id ? pick(id) : onPick(''))} {...hover(id)}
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
  const tool = (Icon, name, onClick, disabled) => (
    <button type="button" aria-label={name} title={name} onClick={onClick} disabled={disabled}
      className="grid h-11 w-11 place-items-center bg-white text-ink transition-colors hover:bg-accent-tint disabled:text-muted/40 disabled:hover:bg-white">
      <Icon aria-hidden className="h-5 w-5" />
    </button>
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

      <div className="mx-auto flex w-full max-w-[27rem] flex-col gap-2">
        <div className="relative overflow-hidden rounded-3xl bg-paper ring-1 ring-rule">
          <svg ref={svgRef} viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden data-zoom={k.toFixed(2)}
            className={`block h-auto w-full select-none ${k > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
            style={{ touchAction: k > 1.01 ? 'none' : 'pan-y' }}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            onPointerLeave={(e) => { if (!moved.current) onUp(e) }} onClickCapture={onClickCapture}
            onDoubleClick={(e) => glide(zoomAt(view, 2, ...at(e)))}>
            <g transform={`translate(${view.x} ${view.y}) scale(${k})`}>
              {order.map((id) => (
                <path key={id} d={MAP_REGIONS[id].d} data-region={id} strokeLinejoin="round" vectorEffect="non-scaling-stroke" strokeWidth={1.5}
                  onClick={() => pickOnMap(id)} {...hover(id)}
                  className={`cursor-pointer transition-colors ${region === id ? 'fill-accent stroke-accent-hover' : `stroke-white ${over === id ? 'fill-accent/60' : 'fill-accent-soft'}`}`}>
                  <title>{label(id)}</title>
                </path>
              ))}
              {order.map(marks)}
            </g>
          </svg>
          <div role="group" aria-label={t.dirMapZoom} className="absolute left-3 top-3 flex flex-col divide-y divide-rule overflow-hidden rounded-xl shadow-soft ring-1 ring-rule">
            {tool(Plus, t.dirZoomIn, () => glide(zoomAt(view, 1.8)), k >= MAX_ZOOM)}
            {tool(Minus, t.dirZoomOut, () => glide(zoomAt(view, 1 / 1.8)), k <= 1)}
            {tool(Maximize, t.dirZoomAll, () => glide(HOME), k <= 1)}
          </div>
          {shown && (
            <div role="status" className="absolute inset-x-3 bottom-3 flex animate-alert-in items-center gap-3 rounded-2xl bg-white p-3 shadow-lift ring-1 ring-rule">
              <Avatar name={shown.name} photoKey={shown.photoKey} size="h-12 w-12 text-base" className="shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{shown.name}</p>
                <p className="truncate text-sm text-muted" dir="auto">{[t.regions[shown.region], shown.area].filter(Boolean).join(' · ')}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <RatingBadge rating={shown.rating} />
                  <Link to={`/physios/${shown.publicId}`} className="text-sm font-semibold text-accent-hover underline underline-offset-4">{t.viewProfile}</Link>
                </div>
              </div>
              <button type="button" aria-label={t.close} onClick={() => setOpen(null)} className="grid h-11 w-11 shrink-0 place-items-center self-start rounded-xl text-muted hover:bg-paper hover:text-ink">
                <X aria-hidden className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>
        <p className="text-xs text-muted">{t.dirMapNote}</p>
      </div>
    </section>
  )
}
