// =============================================================================
// Tabs.jsx — a row of tabs with the sliding dark pill (same look as the physio
// dashboard). tabs: [[key, label, Icon, badge?]]. The pill is measured, so it
// fits any language; arrow keys move between tabs (mirrored in Arabic).
// =============================================================================

import { useLayoutEffect, useRef, useState } from 'react'

export default function Tabs({ tabs, value, onChange, label, idPrefix = 'tab' }) {
  const listRef = useRef(null)
  const [indicator, setIndicator] = useState(null)

  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const measure = () => {
      const el = list.querySelector('[aria-selected="true"]')
      if (el) setIndicator({ left: el.offsetLeft, width: el.offsetWidth, top: el.offsetTop, height: el.offsetHeight })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(list) // a tab can move to another row when the page narrows
    list.querySelectorAll('[role="tab"]').forEach((el) => ro.observe(el))
    return () => ro.disconnect()
  }, [value, tabs])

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
    <div ref={listRef} role="tablist" aria-label={label} className="tabs" onKeyDown={onKey}>
      {indicator && <span aria-hidden className="tab-indicator" style={indicator} />}
      {tabs.map(([key, text, Icon, badge]) => (
        <button key={key} id={`${idPrefix}-${key}`} role="tab" type="button" className="tab" aria-selected={value === key}
          aria-controls={`${idPrefix}-panel`} tabIndex={value === key ? 0 : -1} onClick={() => onChange(key)}>
          <Icon aria-hidden /> {text}
          {badge > 0 && <span className="tab-badge">{badge}</span>}
        </button>
      ))}
    </div>
  )
}
