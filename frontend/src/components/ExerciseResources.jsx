// =============================================================================
// ExerciseResources.jsx — what physios attach to an exercise for their patients.
//   <ResourcePicker exerciseId> (physio): record a video in the app, upload a
//     video, photo or PDF, or add a link; reorder and remove. Works for
//     built-in and physio-made exercises; all of this physio's patients with
//     that exercise see them.
//   <ResourceList resources> (patient or physio): shows them in order.
// Server: backend/src/routes/resources.js. Links: exerciseLinks.js.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { ArrowDown, ArrowUp, Circle, ExternalLink, FileText, Link2, LoaderCircle, Paperclip, Square, SwitchCamera, Trash2, Video } from 'lucide-react'
import { api, apiBlob } from '../api'
import { useLang } from '../i18n/AppLanguage'
import { embedOf, siteOf } from './exerciseLinks'

const MB = 1024 * 1024
const MAX_VIDEO = 50 * MB
const MAX_DOC = 10 * MB
export const MAX_PER_EXERCISE = 6 // same as the server (models/ExerciseResource.js)
const MAX_REC_SECONDS = 120

// one shared request for the physio's resources (many pickers on one page)
let mine = null
const loadMine = (fresh) => {
  if (fresh || !mine) mine = api('/resources/mine').then((d) => d.resources).catch(() => [])
  return mine
}

// A stored file as a blob: URL (the request carries the login)
function useBlob(r) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    if (!r?.hasFile) return
    let url
    apiBlob(`/resources/file/${r._id}`).then((b) => setSrc((url = URL.createObjectURL(b)))).catch(() => {})
    return () => url && URL.revokeObjectURL(url)
  }, [r?._id, r?.hasFile])
  return src
}

function Item({ r }) {
  const { t } = useLang()
  const src = useBlob(r)
  const label = r.title || null
  const wait = <div className="skeleton aspect-video w-full" aria-busy="true" aria-label={t.loading} />
  let body
  if (r.kind === 'link') {
    const embed = embedOf(r.url)
    body = embed
      ? <iframe className="aspect-video w-full rounded-2xl bg-ink" title={label ?? t.rsVideo} loading="lazy" allowFullScreen
          allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" src={embed} />
      : <a className="btn-secondary self-start" href={r.url} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden className="rtl:-scale-x-100" /> {label ?? t.rsOpens(siteOf(r.url))}</a>
    if (!embed) return body
  } else if (!src) {
    body = wait
  } else if (r.kind === 'video') {
    body = <video className="aspect-video w-full rounded-2xl bg-ink" src={src} controls playsInline preload="metadata" aria-label={label ?? t.rsVideo} />
  } else if (r.kind === 'photo') {
    body = <a href={src} target="_blank" rel="noopener"><img src={src} alt={label ?? t.rsPhoto} className="max-h-96 w-full rounded-2xl bg-ink object-contain" /></a>
  } else {
    return <a className="btn-secondary self-start" href={src} target="_blank" rel="noopener"><FileText aria-hidden /> {label ?? t.rsOpenPdf}</a>
  }
  return (
    <figure className="flex flex-col gap-1">
      {body}
      {label && <figcaption className="text-xs text-muted" dir="auto">{label}</figcaption>}
    </figure>
  )
}

export function ResourceList({ resources }) {
  if (!resources?.length) return null
  return <div className="flex flex-col gap-3">{resources.map((r) => <Item key={r._id} r={r} />)}</div>
}

// Big photos are made smaller before upload (max 2000 px, JPEG)
async function shrinkPhoto(file) {
  if (!file.type.startsWith('image/') || file.size < 1.5 * MB || typeof createImageBitmap !== 'function') return file
  try {
    const img = await createImageBitmap(file)
    const k = Math.min(1, 2000 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k)
    c.height = Math.round(img.height * k)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85))
    return blob && blob.size < file.size ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file
  } catch {
    return file
  }
}

// Records a video with the device camera, in the page (720p, small files)
function Recorder({ onDone, onCancel }) {
  const { t } = useLang()
  const live = useRef(null)
  const rec = useRef(null)
  const [facing, setFacing] = useState('environment')
  const [stream, setStream] = useState(null)
  const [error, setError] = useState(false)
  const [secs, setSecs] = useState(null) // seconds recorded, null = not recording
  const [clip, setClip] = useState(null) // { file, url }

  useEffect(() => {
    if (clip) return
    let s, off = false
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true })
      .then((x) => { if (off) x.getTracks().forEach((k) => k.stop()); else { s = x; setStream(x); setError(false) } })
      .catch(() => !off && setError(true))
    if (!navigator.mediaDevices) setError(true)
    return () => { off = true; s?.getTracks().forEach((k) => k.stop()) }
  }, [facing, clip])
  useEffect(() => { if (live.current && stream) live.current.srcObject = stream }, [stream])
  useEffect(() => () => clip && URL.revokeObjectURL(clip.url), [clip])

  useEffect(() => {
    if (secs === null) return
    if (secs >= MAX_REC_SECONDS) { rec.current?.stop(); return }
    const id = setTimeout(() => setSecs((n) => (n === null ? n : n + 1)), 1000)
    return () => clearTimeout(id)
  }, [secs])

  const start = () => {
    const type = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported?.(m)) ?? ''
    const r = new MediaRecorder(stream, { ...(type && { mimeType: type }), videoBitsPerSecond: 1_500_000 })
    const parts = []
    r.ondataavailable = (e) => e.data.size && parts.push(e.data)
    r.onstop = () => {
      const kind = (r.mimeType || 'video/webm').split(';')[0]
      const file = new File(parts, `video.${kind === 'video/mp4' ? 'mp4' : 'webm'}`, { type: kind })
      setSecs(null)
      setClip({ file, url: URL.createObjectURL(file) })
    }
    rec.current = r
    r.start(1000)
    setSecs(0)
  }

  if (error) return (
    <div className="flex flex-col gap-2"><p role="alert" className="alert-error text-sm">{t.rsRecNoCam}</p>
      <button type="button" className="btn-ghost self-start" onClick={onCancel}>{t.cancel}</button></div>
  )
  const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
  return (
    <div className="flex flex-col gap-2">
      {clip
        ? <video className="aspect-video w-full rounded-2xl bg-ink" src={clip.url} controls playsInline aria-label={t.rsVideo} />
        : <video ref={live} className="aspect-video w-full rounded-2xl bg-ink object-cover" autoPlay muted playsInline aria-label={t.rsRecord} />}
      <p className="text-xs text-muted" aria-live="polite">{secs !== null ? `● ${mmss(secs)} / ${mmss(MAX_REC_SECONDS)}` : t.rsRecHelp}</p>
      <div className="flex flex-wrap gap-2">
        {clip ? <>
          <button type="button" className="btn-primary" onClick={() => onDone(clip.file)}>{t.rsRecUse}</button>
          <button type="button" className="btn-secondary" onClick={() => setClip(null)}>{t.rsRecRetake}</button>
        </> : secs === null ? <>
          <button type="button" className="btn-primary" disabled={!stream} onClick={start}><Circle aria-hidden className="fill-current" /> {t.rsRecStart}</button>
          <button type="button" className="btn-secondary" onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}><SwitchCamera aria-hidden /> {t.rsRecSwitch}</button>
        </> : <button type="button" className="btn-danger" onClick={() => rec.current?.stop()}><Square aria-hidden className="fill-current" /> {t.rsRecStop}</button>}
        {secs === null && <button type="button" className="btn-ghost" onClick={onCancel}>{t.cancel}</button>}
      </div>
    </div>
  )
}

export function ResourcePicker({ exerciseId }) {
  const { t, tr } = useLang()
  const [list, setList] = useState(undefined)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [recording, setRecording] = useState(false)
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')

  useEffect(() => {
    let alive = true
    loadMine().then((all) => alive && setList(all.filter((r) => r.exerciseId === exerciseId)))
    return () => { alive = false }
  }, [exerciseId])

  const base = `/resources/${encodeURIComponent(exerciseId)}`
  const run = async (fn, done) => {
    setBusy(true)
    try {
      await fn()
      const all = await loadMine(true)
      setList(all.filter((r) => r.exerciseId === exerciseId))
      if (done) toast.success(done)
      setUrl('')
      setTitle('')
    } catch (err) {
      toast.error(tr(err.message))
    } finally {
      setBusy(false)
    }
  }
  const send = (file) => {
    if (file.size > (file.type.startsWith('video/') ? MAX_VIDEO : MAX_DOC)) return toast.error(t.rsTooBig)
    const form = new FormData()
    form.append('title', title)
    form.append('file', file)
    run(() => api(`${base}/file`, { method: 'POST', body: form }), t.rsSaved)
  }
  const upload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) send(await shrinkPhoto(file))
  }
  const addLink = (e) => { e.preventDefault(); run(() => api(`${base}/link`, { method: 'POST', body: { url, title } }), t.rsSaved) }
  const remove = (r) => run(() => api(`/resources/item/${r._id}`, { method: 'DELETE' }), t.rsRemoved)
  const move = (i, d) => {
    const ids = list.map((r) => r._id)
    ;[ids[i], ids[i + d]] = [ids[i + d], ids[i]]
    run(() => api(`${base}/order`, { method: 'PUT', body: { ids } }))
  }

  if (list === undefined) return null
  const full = list.length >= MAX_PER_EXERCISE
  const kindIcon = { video: Video, photo: Paperclip, file: FileText, link: Link2 }
  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn-ghost self-start" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Paperclip aria-hidden /> {list.length ? t.rsCount(list.length) : t.rsAdd}
      </button>
      {open && (
        <div className="flex animate-fade-up flex-col gap-3 rounded-2xl bg-paper p-4">
          <p className="text-xs text-muted">{t.rsHelp}</p>
          {list.length > 0 && (
            <ol className="flex flex-col gap-3">
              {list.map((r, i) => {
                const Icon = kindIcon[r.kind] ?? Paperclip
                return (
                  <li key={r._id} className="flex flex-col gap-2 rounded-xl bg-white/60 p-2">
                    <div className="flex items-center gap-2 text-sm">
                      <Icon aria-hidden className="h-4 w-4 shrink-0 text-accent" />
                      <span className="min-w-0 flex-1 truncate" dir="auto">{r.title || (r.kind === 'link' ? siteOf(r.url) : t[{ video: 'rsVideo', photo: 'rsPhoto', file: 'rsPdf' }[r.kind]])}</span>
                      <button type="button" className="btn-ghost px-2" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={t.rsUp}><ArrowUp aria-hidden /></button>
                      <button type="button" className="btn-ghost px-2" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label={t.rsDown}><ArrowDown aria-hidden /></button>
                      <button type="button" className="btn-ghost px-2 text-danger" disabled={busy} onClick={() => remove(r)} aria-label={t.rsRemove}><Trash2 aria-hidden /></button>
                    </div>
                    <Item r={r} />
                  </li>
                )
              })}
            </ol>
          )}
          {full ? <p className="text-xs text-muted">{t.rsFull(MAX_PER_EXERCISE)}</p> : recording ? (
            <Recorder onCancel={() => setRecording(false)} onDone={(file) => { setRecording(false); send(file) }} />
          ) : (
            <>
              <label className="field-label">
                <span className="text-xs font-normal">{t.rsTitleLabel}</span>
                <input className="field-sm" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} dir="auto" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => setRecording(true)}><Video aria-hidden /> {t.rsRecord}</button>
                <label className={`btn-secondary cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
                  {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <Paperclip aria-hidden />} {t.rsUpload}
                  <input type="file" accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={upload} disabled={busy} />
                </label>
              </div>
              <form onSubmit={addLink} className="flex flex-wrap gap-2">
                <label className="sr-only" htmlFor={`rs-${exerciseId}`}>{t.rsLink}</label>
                <input id={`rs-${exerciseId}`} className="field-sm min-w-0 flex-1" type="url" dir="ltr" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
                <button className="btn-secondary" disabled={busy || !url.trim()}><Link2 aria-hidden /> {t.rsLink}</button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  )
}
