// =============================================================================
// DemoAdmin.jsx — the review team's "Demo access" tab (admin page, /admin):
// physios who asked to try /demo with sample patients, to approve or decline
// (with an optional note), and those who have access, to revoke. The demo
// never touches real data, so no documents or verification are needed.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { BadgeCheck, Check, FlaskConical, LoaderCircle, X } from 'lucide-react'
import useConfirm from '../../components/useConfirm'
import { api } from '../../api'
import { useLang } from '../../i18n/AppLanguage'

export default function DemoAdmin({ onChanged }) {
  const { t, tr, locale } = useLang()
  const [list, setList] = useState(null)
  const [notes, setNotes] = useState({})
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [confirm, confirmDialog] = useConfirm()
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))

  const load = useCallback(async () => {
    const d = await api('/admin/demo-requests')
    setList(d.requests)
  }, [])
  useEffect(() => { load().catch((e) => setError(e.message)) }, [load])

  const decide = async (p, decision) => {
    if (decision === 'revoke' && !(await confirm({ title: t.adDemoRevoke, message: p.name, confirmLabel: t.adDemoRevoke }))) return
    setError('')
    setBusy(`${p._id}:${decision}`)
    try {
      await api(`/admin/demo-requests/${p._id}`, { method: 'POST', body: { decision, note: notes[p._id] ?? '' } })
      toast.success(t.decisionSaved)
      setNotes((n) => ({ ...n, [p._id]: '' }))
      await load()
      await onChanged()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }

  const spin = (key, Icon) => (busy === key ? <LoaderCircle aria-hidden className="animate-spin" /> : <Icon aria-hidden />)

  return (
    <section className="flex flex-col gap-5">
      <h2 className="section-title mb-0"><FlaskConical aria-hidden className="h-6 w-6 text-amber-ink" /> {t.adDemoTitle}</h2>
      <p className="max-w-3xl text-sm text-muted">{t.adDemoIntro}</p>
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      {!list ? (!error && <div className="skeleton h-40" aria-busy="true" aria-label={t.loading} />)
        : list.length === 0 ? <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{t.adDemoNone}</p>
          : (
            <ul className="flex flex-col gap-3">
              {list.map((p) => {
                const pending = p.demo.status === 'pending'
                return (
                  <li key={p._id} className="panel flex flex-col gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">{p.name} <bdi className="ms-1 text-sm font-medium text-accent" dir="ltr">({p.publicId})</bdi></p>
                        <p className="text-sm text-muted"><bdi dir="ltr">{p.email}</bdi>{p.clinic ? <> · <bdi>{p.clinic}</bdi></> : null}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span className={pending ? 'chip bg-amber-tint text-amber-ink' : 'chip bg-accent-tint text-accent-hover'}>{pending ? t.adDemoWaiting : t.adDemoHasAccess}</span>
                          <span className="chip">{p.verified ? <><BadgeCheck aria-hidden className="h-3.5 w-3.5 text-accent" /> {t.adDemoVerified}</> : t.adDemoUnverified}</span>
                          {p.demo.requestedAt && <span className="text-muted">{t.adDemoRequestedOn(date(p.demo.requestedAt))}</span>}
                        </p>
                      </div>
                    </div>
                    {pending ? (
                      <div className="flex flex-wrap items-end gap-3">
                        <label className="field-label min-w-0 flex-1">{t.adDemoNote}
                          <input className="field" maxLength={500} value={notes[p._id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [p._id]: e.target.value }))} />
                        </label>
                        <button type="button" className="btn-primary" disabled={!!busy} onClick={() => decide(p, 'approve')}>{spin(`${p._id}:approve`, Check)} {t.adDemoApprove}</button>
                        <button type="button" className="btn-secondary" disabled={!!busy} onClick={() => decide(p, 'reject')}>{spin(`${p._id}:reject`, X)} {t.adDemoReject}</button>
                      </div>
                    ) : (
                      <button type="button" className="btn-secondary self-start" disabled={!!busy} onClick={() => decide(p, 'revoke')}>{spin(`${p._id}:revoke`, X)} {t.adDemoRevoke}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
      {confirmDialog}
    </section>
  )
}
