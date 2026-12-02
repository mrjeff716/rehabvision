// =============================================================================
// SessionSummary.jsx — the screen after "Finish session": how many reps
// reached the target, the best and average angle the pose model measured,
// how long it took, and a bar per rep. The pain / incident report the physio
// needs sits underneath, so the patient finishes with one tap.
// The session is already saved (or queued offline) before this shows.
// =============================================================================

import { CircleCheck, CloudOff } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'
import { sessionStats, qualityTone, formatDuration, TONE_CLASS } from '../pose/sessionStats'
import RepChart from './RepChart'
import PainReport from './PainReport'

// One big number with its label underneath
export function Stat({ label, value, sub, tone }) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 rounded-2xl px-3 py-3 sm:px-4 ${tone ?? 'bg-paper text-ink'}`}>
      {/* long words (German, Armenian) wrap instead of pushing the page wider on phones */}
      <dt className="break-words text-[0.7rem] font-semibold uppercase tracking-wide opacity-80 [hyphens:auto] sm:text-xs">{label}</dt>
      <dd className="text-2xl font-bold leading-tight tabular-nums sm:text-3xl"><bdi dir="ltr">{value}</bdi></dd>
      {sub && <dd className="text-xs font-medium opacity-80">{sub}</dd>}
    </div>
  )
}

/**
 * summary = what ExerciseCoach handed over ({ exerciseId, side, plan, reps, performedAt })
 * saved   = true if the server has it, false if it is queued on this device
 * name    = the exercise name in the app language
 * onSave(report) = sends the pain report and closes the screen
 */
export default function SessionSummary({ summary, saved, name, onSave }) {
  const { t } = useLang()
  const s = sessionStats(summary)
  const tone = qualityTone(s.good, s.total)
  const time = formatDuration(s.durationSec)

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <section className="panel flex animate-dialog-in flex-col gap-5" aria-labelledby="summary-title">
        <div className="flex flex-col gap-1">
          <h2 id="summary-title" className="text-2xl font-semibold">{t.sumTitle}</h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <span className="font-semibold text-ink">{name}</span>
            <span className="chip bg-accent-tint text-accent-hover">{t[summary.side]}</span>
          </p>
        </div>

        <p role="status" className={`flex items-center gap-2 text-sm font-medium ${saved ? 'text-accent-hover' : 'text-amber-ink'}`}>
          {saved ? <CircleCheck aria-hidden className="h-4 w-4 shrink-0" /> : <CloudOff aria-hidden className="h-4 w-4 shrink-0" />}
          {saved ? t.sumSaved : t.sumOffline}
        </p>

        <dl className="grid grid-cols-2 gap-3">
          <Stat label={t.sumGoodReps} value={`${s.good}/${s.total}`} sub={t.sumGoodOf(s.good, s.total)} tone={TONE_CLASS[tone]} />
          <Stat label={t.sumBestAngle} value={`${s.bestAngle}°`} sub={t.sumTarget(summary.plan.targetAngle)} />
          <Stat label={t.sumAverage} value={`${s.averageAngle}°`} sub={s.planned ? t.sumPlanned(s.total, s.planned) : null} />
          {time && <Stat label={t.sumTime} value={time} />}
        </dl>

        <p className="rounded-2xl bg-paper px-4 py-3 text-sm font-medium leading-relaxed text-ink">{t.sumPraise[tone]}</p>

        <RepChart peaks={s.peaks} reps={summary.reps} plan={summary.plan} />
      </section>

      <p className="text-center text-sm font-semibold text-muted">{t.sumNext}</p>
      <PainReport onSave={onSave} />
    </div>
  )
}
