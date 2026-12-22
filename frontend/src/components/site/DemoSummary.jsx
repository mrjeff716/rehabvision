// DemoSummary.jsx — after the camera demo: what was counted, kept only on this
// page, then the two useful next steps (tell a physiotherapist, see their side).

import { Link } from 'react-router'
import RepChart from '../RepChart'
import { formatDuration, sessionStats } from '../../pose/sessionStats'
import { useSite } from '../../i18n/site'
import ShareWithPhysio from './ShareWithPhysio'

export function Figures({ items }) {
  return (
    <dl className="grid grid-cols-3 gap-4">
      {items.map(([label, value]) => (
        <div key={label} className="flex min-w-0 flex-col justify-between gap-1">
          <dt className="break-words text-sm text-muted [hyphens:auto]">{label}</dt>
          <dd><bdi dir="ltr" className="text-3xl font-semibold tabular-nums sm:text-4xl">{value}</bdi></dd>
        </div>
      ))}
    </dl>
  )
}

export default function DemoSummary({ result, onAgain, headingRef }) {
  const { summary: s, hero } = useSite()
  const { total, bestAngle, peaks } = sessionStats(result)
  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <div className="flex flex-col gap-6 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink/10 sm:p-7">
        <h2 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold outline-none">{s.title}</h2>
        <Figures items={[[s.reps, total], [s.time, formatDuration(result.seconds)], [s.best, bestAngle == null ? '–' : `${bestAngle}°`]]} />
        {total > 0 ? <RepChart peaks={peaks} reps={result.reps} plan={result.plan} /> : <p className="rounded-xl bg-amber-tint px-4 py-3 text-amber-ink">{s.none}</p>}
        <p className="text-sm text-muted">{s.note}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={onAgain}>{s.again}</button>
          <Link to="/for-physiotherapists#therapists" className="btn-secondary whitespace-normal">{hero.ctaPhysio}</Link>
        </div>
      </div>
      <ShareWithPhysio Heading="h2" />
    </div>
  )
}
