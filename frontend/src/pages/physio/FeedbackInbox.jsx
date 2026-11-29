// =============================================================================
// FeedbackInbox.jsx — admin page, "Feedback" tab: every message patients and
// physios send (issues, feedback, ideas, help). Filter by status and type,
// reply (the sender sees it in their Feedback area), mark done or reopen,
// or email the sender. Server: backend/src/routes/admin.js.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Check, LoaderCircle, Mail, RotateCcw, Send } from 'lucide-react'
import { api } from '../../api'
import { useLang } from '../../i18n/AppLanguage'
import { KINDS } from '../../components/FeedbackPanel'

function Message({ f, onSaved }) {
  const { t, tr, locale } = useLang()
  const [reply, setReply] = useState(f.reply ?? '')
  const [busy, setBusy] = useState('')
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(f.createdAt))
  const Icon = KINDS.find(([k]) => k === f.kind)?.[1]

  const save = (key, body, done) => async () => {
    setBusy(key)
    try {
      await api(`/admin/feedback/${f._id}`, { method: 'POST', body })
      toast.success(done)
      onSaved()
    } catch (e) { toast.error(tr(e.message)) } finally { setBusy('') }
  }
  const spin = (key, I) => (busy === key ? <LoaderCircle aria-hidden className="animate-spin" /> : <I aria-hidden />)

  return (
    <li className={`card flex flex-col gap-3 p-4 ${f.status === 'new' ? 'border-s-4 border-accent' : 'opacity-80'}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="chip">{Icon && <Icon aria-hidden className="h-3.5 w-3.5" />} {t.fbKinds[f.kind]}</span>
        <span className="font-semibold">{f.user?.name ?? '—'}</span>
        <span className="pill-quiet text-xs">{f.role === 'physio' ? t.fbFromPhysio : t.fbFromPatient}</span>
        {f.user?.publicId && <bdi dir="ltr" className="text-xs text-muted">{f.user.publicId}</bdi>}
        <span className="ms-auto text-xs text-muted">{date}</span>
      </div>
      <p className="whitespace-pre-line text-sm" dir="auto">{f.message}</p>
      <label className="field-label">
        {t.fbReplyLabel}
        <textarea className="field min-h-[4rem]" maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} dir="auto" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={!!busy || !reply.trim() || reply === f.reply}
          onClick={save('reply', { reply, status: 'done' }, t.fbReplySent)}>{spin('reply', Send)} {t.fbSendReply}</button>
        {f.status === 'new'
          ? <button className="btn-secondary" disabled={!!busy} onClick={save('done', { status: 'done' }, t.decisionSaved)}>{spin('done', Check)} {t.fbMarkDone}</button>
          : <button className="btn-ghost" disabled={!!busy} onClick={save('open', { status: 'new' }, t.decisionSaved)}>{spin('open', RotateCcw)} {t.fbReopen}</button>}
        {f.user?.email && <a className="btn-ghost" href={`mailto:${f.user.email}`}><Mail aria-hidden /> <bdi dir="ltr">{f.user.email}</bdi></a>}
      </div>
    </li>
  )
}

export default function FeedbackInbox({ onDone }) {
  const { t, tr } = useLang()
  const [status, setStatus] = useState('new')
  const [kind, setKind] = useState('')
  const [list, setList] = useState(null)

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams({ ...(status && { status }), ...(kind && { kind }) })
      setList((await api(`/admin/feedback?${q}`)).feedback)
    } catch (e) { toast.error(tr(e.message)); setList([]) }
  }, [status, kind, tr])
  useEffect(() => { load() }, [load])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <select className="field-sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t.adminStatus}>
          <option value="new">{t.fbStatus.new}</option>
          <option value="done">{t.fbStatus.done}</option>
          <option value="">{t.fbAll}</option>
        </select>
        <select className="field-sm" value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t.fbKindLabel}>
          <option value="">{t.fbAll}</option>
          {KINDS.map(([k]) => <option key={k} value={k}>{t.fbKinds[k]}</option>)}
        </select>
      </div>
      {list === null ? <div className="skeleton h-40" aria-busy="true" aria-label={t.loading} />
        : list.length === 0 ? <p className="panel text-center text-muted">{t.fbNone}</p>
          : <ul className="stagger flex flex-col gap-3">{list.map((f) => <Message key={f._id + f.updatedAt} f={f} onSaved={() => { load(); onDone?.() }} />)}</ul>}
    </div>
  )
}
