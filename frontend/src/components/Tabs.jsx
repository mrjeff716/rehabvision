// =============================================================================
// Tabs.jsx — a row of tabs with the sliding dark pill (physio dashboard and
// admin page). tabs: [[key, label, Icon, badge?]]. One row that scrolls
// sideways inside its outline when there isn't room: round arrows appear at
// the end(s) with more tabs, and the selected tab is always scrolled into
// view. The pill is measured, so it fits any language; arrow keys move between
// tabs (mirrored in Arabic).
// =============================================================================

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export default function Tabs({ tabs, value, onChange, label, idPrefix = 'tab', prevLabel, nextLabel }) {
  const listRef = useRef(null)
  const [indicator, setIndicator] = useState(null)
  const [more, setMore] = useState({ start: false, end: false })

  // Which ends have tabs out of sight (scrollLeft is negative in right-to-left pages)
  const checkEnds = useCallback(() => {
    const el = listRef.current
    if (!el) return
    const x = Math.abs(el.scrollLeft)
    setMore({ start: x > 2, end: x + el.clientWidth < el.scrollWidth - 2 })
  }, [])

  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const measure = () => {
      const el = list.querySelector('[aria-selected="true"]')
      if (el) setIndicator({ left: el.offsetLeft, width: el.offsetWidth })
      checkEnds()
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(list)
    list.querySelectorAll('[role="tab"]').forEach((el) => ro.observe(el))
    return () => ro.disconnect()
  }, [value, tabs, checkEnds])

  // bring the selected tab into sight when the selection changes
  useLayoutEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [value])

  const scroll = (toEnd) => {
    const el = listRef.current
    const rtl = getComputedStyle(el).direction === 'rtl'
    el.scrollBy({ left: (toEnd ? 1 : -1) * (rtl ? -1 : 1) * el.clientWidth * 0.7, behavior: 'smooth' })
  }

  const onKey = (e) => {
    const i = tabs.findIndex(([k]) => k === value)
    const rtl = document.documentElement.dir === 'rtl'
    const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key]
    if (!step) return
    const next = tabs[(i + step + tabs.length) % tabs.length][0]
    onChange(next)
    requestAnimationFrame(() => listRef.current?.querySelector(`#${idPrefix}-${next}`)?.focus())
  }

  return (
    <div className="tabs-wrap">
      <div ref={listRef} role="tablist" aria-label={label} className="tabs" onKeyDown={onKey} onScroll={checkEnds}>
        {indicator && <span aria-hidden className="tab-indicator" style={indicator} />}
        {tabs.map(([key, text, Icon, badge]) => (
          <button key={key} id={`${idPrefix}-${key}`} role="tab" type="button" className="tab" aria-selected={value === key}
            aria-controls={`${idPrefix}-panel`} tabIndex={value === key ? 0 : -1} onClick={() => onChange(key)}>
            <Icon aria-hidden /> {text}
            {badge ? <span className="tab-badge">{badge}</span> : null}
          </button>
        ))}
      </div>
      {/* mouse/touch helpers only: keyboard users move with the arrow keys */}
      {more.start && (
        <span className="tabs-more tabs-more-start">
          <button type="button" tabIndex={-1} aria-label={prevLabel} onClick={() => scroll(false)}><ChevronLeft aria-hidden className="rtl:-scale-x-100" /></button>
        </span>
      )}
      {more.end && (
        <span className="tabs-more tabs-more-end">
          <button type="button" tabIndex={-1} aria-label={nextLabel} onClick={() => scroll(true)}><ChevronRight aria-hidden className="rtl:-scale-x-100" /></button>
        </span>
      )}
    </div>
  )
}
