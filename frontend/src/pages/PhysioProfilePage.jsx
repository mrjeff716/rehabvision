// =============================================================================
// PhysioProfilePage.jsx — /physios/:publicId, one physiotherapist's own page
// for patients: photo, title, verified badge, rating, region/area, experience,
// languages, specialties, bio, practice (clinic, address, map, WhatsApp if
// they opted in), the up-to-3 notes they chose, every public note (paged,
// reportable), and "Add as my physiotherapist" (the same link as typing their
// ID, including the "this physio is full" check).
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'react-hot-toast'
import {
  ArrowLeft, BadgeCheck, Building2, Check, ExternalLink, Home, Languages, LoaderCircle, MapPin, MessageCircle, Star, UserPlus, Video,
} from 'lucide-react'
import { Avatar, FeaturedBanner, RatingBadge } from '../components/physios/parts'
import NoteItem from '../components/physios/NoteItem'
import useReport from '../components/physios/ReportDialog'
import useConfirm from '../components/useConfirm'
import { api } from '../api'
import { useAuth } from '../auth/authContext'
import { useLang } from '../i18n/AppLanguage'

export default function PhysioProfilePage() {
  const { publicId } = useParams()
  const { user, setUser, logout } = useAuth()
  const { t, tr } = useLang()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [notes, setNotes] = useState(null)
  const [error, setError] = useState('')
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, confirmDialog] = useConfirm()
  const [openReport, reportDialog] = useReport('/directory/notes')

  const fail = useCallback((e) => (e.status === 401 ? logout() : e.status === 404 ? setMissing(true) : setError(e.message)), [logout])

  useEffect(() => {
    let alive = true
    setData(null)
    setMissing(false)
    api(`/directory/physios/${encodeURIComponent(publicId)}`)
      .then((d) => { if (alive) { setData(d); setNotes(d.notes) } })
      .catch((e) => alive && fail(e))
    return () => { alive = false }
  }, [publicId, fail])

  useEffect(() => {
    if (data) document.title = `${data.physio.name} · RehabVision`
  }, [data])

  const page = async (n) => {
    try {
      setNotes(await api(`/directory/physios/${encodeURIComponent(publicId)}/notes?page=${n}`))
    } catch (e) {
      fail(e)
    }
  }

  const add = async () => {
    const p = data.physio
    const ok = await confirm({
      title: t.addConfirmTitle(p.name),
      message: user.physio ? `${t.addConfirmMsg} ${t.addConfirmSwitch(user.physio.name)}` : t.addConfirmMsg,
      confirmLabel: t.addConfirmYes,
    })
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      const res = await api('/patient/physio', { method: 'PUT', body: { publicId: p.publicId } })
      setUser(res.user)
      toast.success(t.nowYourPhysio(res.user.physio.name))
      navigate('/')
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const back = (
    <Link to="/physios" className="btn-ghost self-start ps-2"><ArrowLeft aria-hidden className="rtl:-scale-x-100" /> {t.backToList}</Link>
  )

  if (missing) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <p className="card border-dashed px-6 py-10 text-center text-muted">{t.profileNotFound}</p>
      </div>
    )
  }
  if (!data) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label={t.loading}>
        {back}
        {error ? <p role="alert" className="alert-error">{tr(error)}</p> : <><div className="skeleton h-56" /><div className="skeleton h-40" /></>}
      </div>
    )
  }

  const p = data.physio
  const place = [t.regions[p.region], p.area].filter(Boolean).join(' · ')

  return (
    <div className="flex flex-col gap-6">
      {back}
      {error && <p role="alert" className="alert-error">{tr(error)}</p>}

      <section className={`panel flex flex-col gap-5 animate-fade-up ${p.featured ? 'card-featured' : ''}`}>
        {p.featured && <FeaturedBanner region={p.region} className="-mx-5 -mt-5 sm:-mx-7 sm:-mt-7" />}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <span className="relative shrink-0 self-center sm:self-start">
            <Avatar name={p.name} photoKey={p.photoKey} size="h-28 w-28 text-3xl" className={p.featured ? 'avatar-featured' : ''} />
            {p.featured && <span className="avatar-star avatar-star-lg" aria-hidden><Star /></span>}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold sm:text-3xl">
              {p.name}
              <span className="pill-ok text-xs"><BadgeCheck aria-hidden /> {t.verifiedBadge}</span>
              {p.specialist && <span className="pill-ok text-xs">{t.specialistBadge}</span>}
            </h1>
            {p.title && <p className="text-muted" dir="auto">{p.title}</p>}
            <div className="flex flex-wrap items-center gap-2"><RatingBadge rating={p.rating} /></div>
            {place && <p className="flex items-center gap-1.5 text-sm text-muted"><MapPin aria-hidden className="h-4 w-4" /><span dir="auto">{place}</span></p>}
            <p className="text-sm font-semibold">{p.years != null && t.yearsExp(p.years)}</p>
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            {data.isMyPhysio ? (
              <span className="pill-ok"><Check aria-hidden /> {t.alreadyMyPhysio}</span>
            ) : (
              <>
                <button className="btn-primary btn-lg" onClick={add} disabled={busy || data.full}>
                  {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <UserPlus aria-hidden />} {t.addAsMyPhysio}
                </button>
                {data.full && <p className="max-w-xs text-sm text-muted">{t.physioFullNote}</p>}
              </>
            )}
          </div>
        </div>

        <dl className="grid gap-4 border-t border-rule pt-5 sm:grid-cols-2">
          {p.languages.length > 0 && (
            <div className="flex gap-3"><Languages aria-hidden className="mt-0.5 h-5 w-5 text-accent" />
              <div><dt className="text-sm font-semibold text-muted">{t.profileLanguages}</dt><dd>{p.languages.map((l) => t.langNames[l]).join(', ')}</dd></div>
            </div>
          )}
          {(p.homeVisits || p.online) && (
            <div className="flex flex-wrap items-start gap-2">
              {p.homeVisits && <span className="chip bg-accent-tint text-accent-hover"><Home aria-hidden className="h-3.5 w-3.5" /> {t.homeVisits}</span>}
              {p.online && <span className="chip bg-accent-tint text-accent-hover"><Video aria-hidden className="h-3.5 w-3.5" /> {t.onlineFollowUp}</span>}
            </div>
          )}
          {p.specialties.length > 0 && (
            <div className="sm:col-span-2">
              <dt className="mb-2 text-sm font-semibold text-muted">{t.profileSpecialties}</dt>
              <dd><ul className="flex flex-wrap gap-2">{p.specialties.map((s) => <li key={s} className="chip">{t.specialtyNames[s]}</li>)}</ul></dd>
            </div>
          )}
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {p.bio && (
          <section className="panel">
            <h2 className="section-title">{t.profileAbout}</h2>
            <p className="whitespace-pre-line leading-relaxed" lang={p.bioLang ?? undefined} dir="auto">{p.bio}</p>
          </section>
        )}
        {(p.clinic || p.clinicAddress || p.mapUrl || p.whatsapp) && (
          <section className="panel flex flex-col gap-3">
            <h2 className="section-title mb-2">{t.profilePractice}</h2>
            {p.clinic && <p className="flex items-center gap-2 font-semibold"><Building2 aria-hidden className="h-5 w-5 text-accent" /><span dir="auto">{p.clinic}</span></p>}
            {p.clinicAddress && <p className="text-sm text-muted" dir="auto"><span className="sr-only">{t.profileClinicAddress}: </span>{p.clinicAddress}</p>}
            <div className="flex flex-wrap gap-2">
              {p.mapUrl && (
                <a className="btn-secondary" href={p.mapUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden className="rtl:-scale-x-100" /> {t.profileMap} <span className="sr-only">{t.opensNewTab}</span>
                </a>
              )}
              {p.whatsapp && (
                <a className="btn-secondary" href={`https://wa.me/${p.whatsapp}`} target="_blank" rel="noopener noreferrer">
                  <MessageCircle aria-hidden /> {t.profileWhatsapp} <span className="sr-only">{t.opensNewTab}</span>
                </a>
              )}
            </div>
          </section>
        )}
      </div>

      {p.featuredNotes.length > 0 && (
        <section>
          <h2 className="section-title">{t.profileFeaturedNotes}</h2>
          <ul className="stagger grid gap-3 md:grid-cols-3">
            {p.featuredNotes.map((n) => <li key={n._id}><NoteItem n={n} featured onReport={openReport} /></li>)}
          </ul>
        </section>
      )}

      <section>
        <h2 className="section-title">{t.profileAllNotes}</h2>
        {!notes || notes.total === 0 ? (
          <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{t.profileNoNotes}</p>
        ) : (
          <>
            <ul className="flex flex-col gap-3">
              {notes.notes.map((n) => (
                <li key={n._id}><NoteItem n={n} onReport={openReport} /></li>
              ))}
            </ul>
            {notes.pages > 1 && (
              <nav className="mt-4 flex items-center justify-center gap-3" aria-label={t.profileAllNotes}>
                <button className="btn-secondary" disabled={notes.page <= 1} onClick={() => page(notes.page - 1)}>
                  <ArrowLeft aria-hidden className="rtl:-scale-x-100" /> {t.prevPage}
                </button>
                <span className="text-sm text-muted">{t.notesPage(notes.page, notes.pages)}</span>
                <button className="btn-secondary" disabled={notes.page >= notes.pages} onClick={() => page(notes.page + 1)}>
                  {t.nextPage} <ArrowLeft aria-hidden className="-scale-x-100 rtl:scale-x-100" />
                </button>
              </nav>
            )}
          </>
        )}
      </section>

      {confirmDialog}
      {reportDialog}
    </div>
  )
}
