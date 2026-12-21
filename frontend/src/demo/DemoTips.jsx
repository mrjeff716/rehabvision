// =============================================================================
// DemoTips.jsx — the demo's help: the first time the physio presses a button
// (or tab) that has a tip, the tip appears at the top of the screen. Tips are
// matched by the button's own (translated) label, so the real pages need no
// changes. Seen tips are remembered on this device; tips can be turned off
// and shown again.
// =============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Lightbulb, X } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { tipFor, tipTable } from './tipMatch'

const SEEN_KEY = 'demoTipsSeen'
const OFF_KEY = 'demoTipsOff'

const readSeen = () => {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')) } catch { return new Set() }
}
const writeSeen = (set) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...set])) } catch { /* ignore */ } }
const readOff = () => { try { return localStorage.getItem(OFF_KEY) === '1' } catch { return false } }
const writeOff = (off) => {
  try {
    if (off) localStorage.setItem(OFF_KEY, '1')
    else localStorage.removeItem(OFF_KEY)
  } catch { /* ignore */ }
}

export default function DemoTips({ rootRef }) {
  const { t } = useLang()
  const [tip, setTip] = useState(null)
  const [off, setOff] = useState(readOff)
  const table = useMemo(() => tipTable(t), [t])

  const show = useCallback((key) => {
    if (readOff()) return
    const seen = readSeen()
    if (seen.has(key)) return
    seen.add(key)
    writeSeen(seen)
    setTip(key)
  }, [])

  // First visit: the welcome tip
  useEffect(() => { show('welcome') }, [show])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const onClick = (e) => {
      const el = e.target.closest?.('button, a, [role="tab"]')
      if (!el || !root.contains(el) || el.closest('[data-demo-tip]')) return
      const key = tipFor(table, el.getAttribute('aria-label') || el.textContent)
      if (key) show(key)
    }
    root.addEventListener('click', onClick, true)
    return () => root.removeEventListener('click', onClick, true)
  }, [rootRef, table, show])

  const turnOff = () => { writeOff(true); setOff(true); setTip(null) }
  const again = () => { writeSeen(new Set()); writeOff(false); setOff(false); setTip(null); setTimeout(() => show('welcome'), 0) }

  return (
    <>
      {tip && t.tips[tip] && (
        <div data-demo-tip className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-3">
          <div role="status" aria-live="polite"
            className="pointer-events-auto flex w-full max-w-xl animate-alert-in items-start gap-3 rounded-3xl bg-ink p-4 text-white shadow-lift">
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-white/10 text-amber"><Lightbulb className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-accent-soft">{t.demoTipLabel}</p>
              <p className="mt-0.5 text-sm leading-relaxed">{t.tips[tip]}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-ink transition hover:bg-accent-tint" onClick={() => setTip(null)}>{t.demoGotIt}</button>
                <button type="button" className="rounded-full px-3 py-1.5 text-sm font-semibold text-white/75 transition hover:text-white" onClick={turnOff}>{t.demoTipsOff}</button>
              </div>
            </div>
            <button type="button" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white" onClick={() => setTip(null)} aria-label={t.demoGotIt}>
              <X aria-hidden className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
      {off && (
        <button type="button" data-demo-tip className="btn-ghost text-sm" onClick={again}>
          <Lightbulb aria-hidden /> {t.demoTipsAgain}
        </button>
      )}
    </>
  )
}
