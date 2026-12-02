// =============================================================================
// RepChart.jsx — one bar per rep the pose model counted: how far the patient
// got towards the physio's target (the dashed line). Teal = reached the
// target, amber = short of it. Used by the session summary and the history.
// Always drawn left-to-right (rep 1 first), even in Arabic, like the coach's
// range bar.
// =============================================================================

import { useLang } from '../i18n/AppLanguage'

export default function RepChart({ peaks, reps, plan }) {
  const { t } = useLang()
  const range = (plan?.targetAngle ?? 0) - (plan?.startAngle ?? 0)
  const progress = (deg) => (range ? Math.max(0, (deg - plan.startAngle) / range) : 0)
  const top = Math.max(1.15, ...peaks.map(progress)) // room above the target line
  const good = reps.filter((r) => r.reachedTarget).length

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-semibold text-muted">{t.sumChartTitle}</figcaption>
      <div dir="ltr" role="img" aria-label={t.sumChartLabel(good, reps.length, plan.targetAngle)}
        className="rounded-2xl bg-paper px-3 pb-2 pt-3">
        <div className="relative flex h-24 items-end gap-[3px]">
          {/* the target line */}
          <span aria-hidden className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-accent/60"
            style={{ bottom: `${(1 / top) * 100}%` }} />
          {peaks.map((deg, i) => (
            <span key={i} title={t.sumRep(i + 1, deg)}
              className={`rep-bar min-w-[2px] max-w-8 flex-1 rounded-t-md ${reps[i]?.reachedTarget ? 'bg-success' : 'bg-amber'}`}
              style={{ height: `${Math.max(4, (progress(deg) / top) * 100)}%`, animationDelay: `${Math.min(i, 30) * 25}ms` }} />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted">
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-2.5 rounded-sm bg-success" />{t.sumReached}</span>
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-2.5 rounded-sm bg-amber" />{t.sumShort}</span>
        <span className="flex items-center gap-1.5"><i aria-hidden className="w-3 border-t-2 border-dashed border-accent/60" />{t.sumTarget(plan.targetAngle)}</span>
      </div>
    </figure>
  )
}
