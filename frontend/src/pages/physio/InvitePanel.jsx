// =============================================================================
// InvitePanel.jsx — Patients tab: invite a patient. Patients can only link to a
// physio with a one-time invite (link or code) the physio creates here, so no
// one can add themselves to a physio's list. Each invite works once and
// expires after 14 days; unused ones can be cancelled.
// Server: backend/src/routes/physio.js (/physio/invites).
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Copy, LoaderCircle, MessageCircle, Send, UserPlus, X } from 'lucide-react'
import { api } from '../../api'
import { useLang } from '../../i18n/AppLanguage'

const linkFor = (code) => `${window.location.origin}/join/${code}`

export default function InvitePanel() {
  const { t, tr, locale } = useLang()
  const [list, setList] = useState(null)
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState('')
  const [fresh, setFresh] = useState(null) // the invite just created, shown big
  const date = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))

  const load = useCallback(() => api('/physio/invites').then((d) => setList(d.invites)).catch(() => setList([])), [])
  useEffect(() => { load() }, [load])

  const create = async (e) => {
    e.preventDefault()
    setBusy('new')
    try {
      const { invite } = await api('/physio/invites', { method: 'POST', body: { label } })
      setFresh(invite)
      setLabel('')
      load()
    } catch (err) {
      toast.error(tr(err.message))
    } finally {
      setBusy('')
    }
  }
  const cancel = async (inv) => {
    setBusy(inv._id)
    try {
      await api(`/physio/invites/${inv._id}`, { method: 'DELETE' })
      if (fresh?._id === inv._id) setFresh(null)
      load()
    } catch (err) {
      toast.error(tr(err.message))
    } finally {
      setBusy('')
    }
  }
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); toast.success(t.invCopied) } catch { toast.error(t.invCopyFailed) }
  }
  const share = (inv) => `https://wa.me/?text=${encodeURIComponent(t.invShareText(linkFor(inv.code), inv.code))}`

  const open = list?.filter((i) => i.state === 'open') ?? []
  const past = list?.filter((i) => i.state !== 'open').slice(0, 10) ?? []
  const pill = { used: 'pill-ok', expired: 'pill-quiet', revoked: 'pill-quiet' }

  return (
    <section data-tour="invite" className="panel flex flex-col gap-4">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-semibold"><UserPlus aria-hidden className="text-accent" /> {t.invTitle}</h2>
        <p className="text-sm text-muted">{t.invIntro}</p>
      </div>
      <form onSubmit={create} className="flex flex-wrap items-end gap-2">
        <label className="field-label min-w-0 basis-full sm:basis-auto sm:flex-1">
          {t.invLabel}
          <input className="field" maxLength={60} value={label} placeholder={t.invLabelPh} onChange={(e) => setLabel(e.target.value)} dir="auto" />
        </label>
        <button className="btn-primary" disabled={!!busy}>
          {busy === 'new' ? <LoaderCircle aria-hidden className="animate-spin" /> : <Send aria-hidden className="rtl:-scale-x-100" />} {t.invCreate}
        </button>
      </form>

      {fresh && (
        <div role="status" className="flex animate-alert-in flex-col gap-3 rounded-2xl bg-accent-tint p-4 ring-2 ring-accent/40">
          <p className="text-sm font-semibold text-accent-hover">{t.invReady(fresh.label)}</p>
          <p className="text-3xl font-semibold tracking-widest" dir="ltr">{fresh.code}</p>
          <p className="break-all text-sm" dir="ltr">{linkFor(fresh.code)}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => copy(linkFor(fresh.code))}><Copy aria-hidden /> {t.invCopyLink}</button>
            <a className="btn-secondary" href={share(fresh)} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden /> {t.invWhatsapp}</a>
          </div>
          <p className="text-xs text-muted">{t.invOnce(date(fresh.expiresAt))}</p>
        </div>
      )}

      {list === null ? <div className="skeleton h-16" aria-busy="true" aria-label={t.loading} /> : (
        <>
          {open.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-muted">{t.invOpen(open.length)}</h3>
              <ul className="flex flex-col gap-2">
                {open.map((i) => (
                  <li key={i._id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-paper px-3 py-2 text-sm">
                    <bdi dir="ltr" className="font-semibold tracking-wider">{i.code}</bdi>
                    {i.label && <span dir="auto">· {i.label}</span>}
                    <span className="text-xs text-muted">{t.invUntil(date(i.expiresAt))}</span>
                    <span className="ms-auto flex gap-1">
                      <button type="button" className="btn-ghost" onClick={() => copy(linkFor(i.code))} aria-label={t.invCopyLink}><Copy aria-hidden /></button>
                      <button type="button" className="btn-ghost" disabled={busy === i._id} onClick={() => cancel(i)} aria-label={t.invCancel}><X aria-hidden /></button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {past.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold text-muted">{t.invPast}</summary>
              <ul className="mt-2 flex flex-col gap-1">
                {past.map((i) => (
                  <li key={i._id} className="flex flex-wrap items-center gap-2">
                    <span className={`${pill[i.state]} text-xs`}>{t.invState[i.state]}</span>
                    <bdi dir="ltr">{i.code}</bdi>
                    {i.state === 'used' && i.usedBy && <span>· {i.usedBy}</span>}
                    {i.label && <span className="text-muted" dir="auto">· {i.label}</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  )
}
