// =============================================================================
// DirectoryAdmin.jsx — the review team's tools for the Physiotherapists page
// (admin page, /admin, the Featuring and Reported notes tabs):
//   Featuring: price per day and slots per region; Whish/OMT payments to
//     confirm; who is featured now (and booked), grouped by region with days
//     left, to extend or cancel; feature any listed physio for free/sponsored.
//   Reported notes: keep, hide the note, or remove the rating (abuse), with an
//     optional note emailed to the reporter.
//   Profile photos: remove an inappropriate one (the physio is emailed).
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Check, EyeOff, Flag, ImageOff, LoaderCircle, Megaphone, Plus, Trash2, X } from 'lucide-react'
import { Avatar, StarsStatic } from '../../components/physios/parts'
import useConfirm from '../../components/useConfirm'
import { api } from '../../api'
import { useLang } from '../../i18n/AppLanguage'
import { REGIONS } from '../../billing/pricing'

const amount = (n) => (Number.isInteger(Number(n)) ? String(n) : Number(n).toFixed(2))

function useAction(onDone) {
  const { t } = useLang()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const run = async (key, fn, message = t.decisionSaved) => {
    setError('')
    setBusy(key)
    try {
      await fn()
      toast.success(message)
      await onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }
  return { busy, error, run }
}

function Spinner({ on, Icon }) {
  return on ? <LoaderCircle aria-hidden className="animate-spin" /> : Icon ? <Icon aria-hidden /> : null
}

function FeaturingAdmin({ onChanged }) {
  const { t, tr, locale } = useLang()
  const [data, setData] = useState(null)
  const [settings, setSettings] = useState(null)
  const [grant, setGrant] = useState({ physioId: '', region: '', days: 7 })
  const [extendDays, setExtendDays] = useState({})
  const [confirm, confirmDialog] = useConfirm()
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))

  const load = useCallback(async () => {
    const d = await api('/admin/featuring')
    setData(d)
    setSettings((s) => s ?? { pricePerDay: d.settings.pricePerDay, slotsPerRegion: d.settings.slotsPerRegion })
  }, [])
  useEffect(() => { load().catch((e) => setData({ error: e.message })) }, [load])
  const { busy, error, run } = useAction(async () => { await load(); await onChanged() })

  if (!data) return <div className="skeleton h-40" aria-busy="true" aria-label={t.loading} />
  if (data.error) return <p role="alert" className="alert-error">{tr(data.error)}</p>

  const byRegion = Object.keys(REGIONS).map((r) => [r, data.placements.filter((p) => p.region === r)]).filter(([, list]) => list.length)
  const activeIn = (r) => data.placements.filter((p) => p.region === r && p.state === 'active').length

  return (
    <section className="flex flex-col gap-5">
      <h2 className="section-title mb-0"><Megaphone aria-hidden className="h-6 w-6 text-amber-ink rtl:-scale-x-100" /> {t.adFeatTitle}</h2>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}

      <form className="panel flex flex-wrap items-end gap-4" onSubmit={(e) => {
        e.preventDefault()
        run('settings', () => api('/admin/featuring/settings', { method: 'PUT', body: { pricePerDay: Number(settings.pricePerDay), slotsPerRegion: Number(settings.slotsPerRegion) } }), t.adSettingsSaved)
      }}>
        <h3 className="w-full font-semibold">{t.adFeatSettings}</h3>
        <label className="field-label">{t.adPricePerDay}
          <input className="field-sm w-32" type="number" min="0" max="100" step="0.01" required value={settings.pricePerDay} onChange={(e) => setSettings({ ...settings, pricePerDay: e.target.value })} />
        </label>
        <label className="field-label">{t.adSlots}
          <input className="field-sm w-24" type="number" min="1" max="10" step="1" required value={settings.slotsPerRegion} onChange={(e) => setSettings({ ...settings, slotsPerRegion: e.target.value })} />
        </label>
        <button className="btn-secondary" disabled={busy === 'settings'}><Spinner on={busy === 'settings'} /> {t.adSaveSettings}</button>
      </form>

      <div className="panel flex flex-col gap-3">
        <h3 className="font-semibold">{t.adPending}</h3>
        {data.pending.length === 0 ? <p className="text-sm text-muted">{t.adNoPending}</p> : (
          <ul className="flex flex-col gap-3">
            {data.pending.map((f) => (
              <li key={f._id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-paper p-4">
                <span className="me-auto flex flex-col">
                  <span className="font-semibold">{f.physio.name} <bdi dir="ltr" className="text-sm font-medium text-muted">{f.physio.publicId}</bdi></span>
                  <span className="text-sm">{t.regions[f.region]} · {t.ftDays(f.days)} · <b className="tabular-nums">${amount(f.amount)}</b></span>
                  <span className="text-sm text-muted"><bdi dir="ltr">{t.adPaidVia(f.method === 'omt' ? 'OMT' : 'Whish', f.reference)}</bdi> · {t.submitted(date(f.createdAt))}</span>
                  <span className="text-xs text-muted">{t.adWouldStart(date(f.nextFree))}</span>
                </span>
                <button className="btn-primary" disabled={!!busy} onClick={() => run(`c${f._id}`, () => api(`/admin/featuring/${f._id}`, { method: 'POST', body: { decision: 'confirm' } }))}>
                  <Spinner on={busy === `c${f._id}`} Icon={Check} /> {t.adConfirm}
                </button>
                <button className="btn-danger" disabled={!!busy} onClick={() => run(`r${f._id}`, () => api(`/admin/featuring/${f._id}`, { method: 'POST', body: { decision: 'reject' } }))}>
                  <Spinner on={busy === `r${f._id}`} Icon={X} /> {t.adNotReceived}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="panel flex flex-col gap-4">
        <h3 className="font-semibold">{t.adActive}</h3>
        {byRegion.length === 0 ? <p className="text-sm text-muted">{t.adNoActive}</p> : byRegion.map(([region, list]) => (
          <div key={region} className="flex flex-col gap-2">
            <h4 className="flex flex-wrap items-baseline gap-2 font-semibold">{t.regions[region]} <span className="text-sm font-normal text-muted">{t.adSlotsUsed(activeIn(region), data.settings.slotsPerRegion)}</span></h4>
            <ul className="flex flex-col gap-2">
              {list.map((f) => (
                <li key={f._id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-paper p-3 text-sm">
                  <span className={f.state === 'active' ? 'pill-ok' : 'pill-wait'}>{t.ftState[f.state]}</span>
                  <span className="font-semibold">{f.physio?.name}</span>
                  {f.state === 'scheduled' && <span className="text-muted">{t.ftFrom(date(f.startsAt))}</span>}
                  <span className="text-muted">{t.ftUntil(date(f.endsAt))}</span>
                  {f.state === 'active' && <span className="font-semibold text-accent-hover">{t.ftDaysLeft(f.daysLeft)}</span>}
                  {f.free && <span className="pill-quiet text-xs">{t.ftFree}</span>}
                  <span className="ms-auto flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5"><span className="sr-only">{t.adExtendDays}</span>
                      <input className="field-sm w-20" type="number" min="1" max="90" aria-label={t.adExtendDays} value={extendDays[f._id] ?? 7}
                        onChange={(e) => setExtendDays({ ...extendDays, [f._id]: e.target.value })} />
                    </label>
                    <button className="btn-secondary min-h-0 py-1.5" disabled={!!busy}
                      onClick={() => run(`e${f._id}`, () => api(`/admin/featuring/${f._id}/extend`, { method: 'POST', body: { days: Number(extendDays[f._id] ?? 7) } }))}>
                      <Spinner on={busy === `e${f._id}`} Icon={Plus} /> {t.adExtend}
                    </button>
                    <button className="btn-danger min-h-0 py-1.5" disabled={!!busy} onClick={async () => {
                      if (!(await confirm({ title: t.adCancelTitle(f.physio?.name ?? ''), message: t.adCancelMsg, confirmLabel: t.adCancel }))) return
                      run(`x${f._id}`, () => api(`/admin/featuring/${f._id}/cancel`, { method: 'POST' }))
                    }}>
                      <Spinner on={busy === `x${f._id}`} Icon={X} /> {t.adCancel}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <form className="panel flex flex-col gap-3" onSubmit={(e) => {
        e.preventDefault()
        run('grant', () => api('/admin/featuring/grant', { method: 'POST', body: { ...grant, days: Number(grant.days) } }), t.adGranted)
      }}>
        <h3 className="font-semibold">{t.adGrant}</h3>
        <p className="text-sm text-muted">{t.adGrantHelp}</p>
        <div className="grid gap-3 sm:grid-cols-[2fr_1.5fr_0.7fr_auto] sm:items-end">
          <label className="field-label">{t.adGrantPhysio}
            <select className="field-sm" required value={grant.physioId} onChange={(e) => {
              const p = data.eligible.find((x) => x._id === e.target.value)
              setGrant({ ...grant, physioId: e.target.value, region: p?.region ?? grant.region })
            }}>
              <option value="">{t.adChoose}</option>
              {data.eligible.map((p) => <option key={p._id} value={p._id}>{p.name} ({p.publicId})</option>)}
            </select>
          </label>
          <label className="field-label">{t.dirRegion}
            <select className="field-sm" required value={grant.region} onChange={(e) => setGrant({ ...grant, region: e.target.value })}>
              <option value="">{t.adChoose}</option>
              {Object.keys(REGIONS).map((r) => <option key={r} value={r}>{t.regions[r]}</option>)}
            </select>
          </label>
          <label className="field-label">{t.adGrantDays}
            <input className="field-sm" type="number" min="1" max="90" required value={grant.days} onChange={(e) => setGrant({ ...grant, days: e.target.value })} />
          </label>
          <button className="btn-primary" disabled={busy === 'grant'}><Spinner on={busy === 'grant'} Icon={Megaphone} /> {t.adGrantDo}</button>
        </div>
      </form>
      {confirmDialog}
    </section>
  )
}

function Report({ r, run, busy }) {
  const { t, locale } = useLang()
  const [note, setNote] = useState('')
  const [notify, setNotify] = useState(true)
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))
  const act = (action) => run(`${action}${r._id}`, () => api(`/admin/ratings/${r._id}`, { method: 'POST', body: { action, note, notify } }), t.adDone)
  return (
    <li className="panel flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <StarsStatic value={r.stars} label={t.starLabel(r.stars)} />
        <span className="text-sm font-semibold">{t.adAbout(r.physio?.name ?? '')}</span>
        <span className="text-xs text-muted"><bdi>{r.author ?? t.anonymous}</bdi> · {date(r.updatedAt)}</span>
        {r.hidden && <span className="pill-bad text-xs"><EyeOff aria-hidden /> {t.ppHidden}</span>}
      </div>
      <blockquote className="well whitespace-pre-line" lang={r.lang ?? undefined} dir="auto">{r.note}</blockquote>
      <div>
        <p className="text-sm font-semibold"><Flag aria-hidden className="me-1 inline h-4 w-4 text-danger" /> {t.adReportedTimes(r.reports.length)}</p>
        <ul className="mt-1 flex flex-col gap-1 text-sm">
          {r.reports.map((x, i) => (
            <li key={i} className="text-muted"><bdi className="font-semibold text-ink">{x.name ?? '?'}</bdi> ({t.adReporterRole[x.role]}), {date(x.at)}: <span dir="auto">{x.reason ?? t.adNoReason}</span></li>
          ))}
        </ul>
      </div>
      <label className="field-label">{t.adNoteToReporter}
        <input className="field-sm" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} dir="auto" />
      </label>
      <label className="consent"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /><span>{t.adNotifyReporter}</span></label>
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary" disabled={!!busy} onClick={() => act('keep')}><Spinner on={busy === `keep${r._id}`} Icon={Check} /> {t.adKeep}</button>
        <button className="btn-dark" disabled={!!busy} onClick={() => act('hide')}><Spinner on={busy === `hide${r._id}`} Icon={EyeOff} /> {t.adHide}</button>
        <button className="btn-danger" disabled={!!busy} onClick={() => act('remove')}><Spinner on={busy === `remove${r._id}`} Icon={Trash2} /> {t.adRemove}</button>
      </div>
    </li>
  )
}

function ModerationAdmin({ onChanged }) {
  const { t, tr } = useLang()
  const [reports, setReports] = useState(null)
  const [photos, setPhotos] = useState(null)
  const [confirm, confirmDialog] = useConfirm()
  const load = useCallback(async () => {
    const [r, p] = await Promise.all([api('/admin/reports'), api('/admin/photos')])
    setReports(r.reports)
    setPhotos(p.photos)
  }, [])
  useEffect(() => { load().catch(() => { setReports([]); setPhotos([]) }) }, [load])
  const { busy, error, run } = useAction(async () => { await load(); await onChanged() })

  return (
    <>
      <section className="flex flex-col gap-4">
        <h2 className="section-title mb-0"><Flag aria-hidden className="h-6 w-6 text-danger" /> {t.adModTitle}</h2>
        {error && <p role="alert" className="alert-error">{tr(error)}</p>}
        {!reports ? <div className="skeleton h-24" aria-busy="true" aria-label={t.loading} />
          : reports.length === 0 ? <p className="text-sm text-muted">{t.adNoReports}</p>
            : <ul className="flex flex-col gap-4">{reports.map((r) => <Report key={r._id} r={r} run={run} busy={busy} />)}</ul>}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="section-title mb-0"><ImageOff aria-hidden className="h-6 w-6 text-accent" /> {t.adPhotosTitle}</h2>
        {!photos ? <div className="skeleton h-24" aria-busy="true" aria-label={t.loading} />
          : photos.length === 0 ? <p className="text-sm text-muted">{t.adNoPhotos}</p> : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {photos.map((p) => (
                <li key={p.key} className="card flex flex-col items-center gap-2 p-3 text-center">
                  <Avatar name={p.physio.name} photoKey={p.key} size="h-20 w-20 text-xl" />
                  <span className="text-sm font-semibold">{p.physio.name}</span>
                  <button className="btn-danger min-h-0 py-1.5" disabled={!!busy} onClick={async () => {
                    if (!(await confirm({ title: t.adRemovePhotoTitle(p.physio.name), message: t.adRemovePhotoMsg, confirmLabel: t.adRemovePhoto }))) return
                    run(`p${p.key}`, () => api(`/admin/photos/${p.physio._id}/remove`, { method: 'POST', body: {} }), t.adDone)
                  }}>
                    <Spinner on={busy === `p${p.key}`} Icon={Trash2} /> {t.adRemovePhoto}
                  </button>
                </li>
              ))}
            </ul>
          )}
      </section>
      {confirmDialog}
    </>
  )
}

// tab: "featuring" (placements, payments, free featuring) or "reports" (notes, photos)
export default function DirectoryAdmin({ tab, onChanged }) {
  return (
    <div className="flex flex-col gap-8">
      {tab === 'featuring' ? <FeaturingAdmin onChanged={onChanged} /> : <ModerationAdmin onChanged={onChanged} />}
    </div>
  )
}
