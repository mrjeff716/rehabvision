// =============================================================================
// NoteItem.jsx — one patient note: stars, the text exactly as written (its own
// lang/dir), the author's display choice ("Maria H." or "Anonymous"), date.
// =============================================================================

import { Flag, Quote } from 'lucide-react'
import { StarsStatic } from './parts'
import { useLang } from '../../i18n/AppLanguage'

export default function NoteItem({ n, featured = false, onReport, children }) {
  const { t, locale } = useLang()
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(n.updatedAt ?? n.createdAt))
  return (
    <figure className={`flex flex-col gap-2 rounded-2xl p-4 ${featured ? 'bg-accent-tint/70 ring-1 ring-accent/20' : 'bg-paper'}`}>
      <div className="flex items-center justify-between gap-2">
        <StarsStatic value={n.stars} label={t.starLabel(n.stars)} />
        {onReport && (
          <button type="button" className="btn-ghost min-h-0 px-2 py-1 text-xs" onClick={() => onReport(n._id)}>
            <Flag aria-hidden className="h-3.5 w-3.5" /> {t.reportNote}
          </button>
        )}
      </div>
      <blockquote className="flex gap-2 text-ink">
        {featured && <Quote aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent rtl:-scale-x-100" />}
        <p className="whitespace-pre-line leading-relaxed" lang={n.lang ?? undefined} dir="auto">{n.note}</p>
      </blockquote>
      <figcaption className="text-xs text-muted">
        <bdi>{n.author ?? t.anonymous}</bdi> · {date}{n.edited ? ` · ${t.edited}` : ''}
      </figcaption>
      {children}
    </figure>
  )
}
