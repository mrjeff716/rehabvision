// =============================================================================
// ExerciseVideo.jsx — model videos for exercises.
//   <VideoPicker exerciseId> (physio): add a YouTube link or upload a clip
//     (MP4/WebM/MOV, max 15 MB), see it, remove it. Works for built-in and
//     physio-made exercises; it is shown to all of this physio's patients.
//   <VideoPlayer video> (patient or physio): plays it.
// Server: backend/src/routes/videos.js.
// =============================================================================

import { useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Film, Link2, LoaderCircle, Trash2, Upload } from 'lucide-react'
import { api, apiBlob } from '../api'
import { useLang } from '../i18n/AppLanguage'

const MAX = 15 * 1024 * 1024

// one shared request for the physio's videos (many pickers on one page)
let mine = null
const loadMine = (fresh) => {
  if (fresh || !mine) mine = api('/videos/mine').then((d) => d.videos).catch(() => [])
  return mine
}

export function VideoPlayer({ video }) {
  const { t } = useLang()
  const [src, setSrc] = useState(null)
  useEffect(() => {
    if (!video?.hasFile) return
    let url
    apiBlob(`/videos/file/${video._id}`).then((b) => setSrc((url = URL.createObjectURL(b)))).catch(() => {})
    return () => url && URL.revokeObjectURL(url)
  }, [video?._id, video?.hasFile, video?.updatedAt])
  if (video?.youtubeId) {
    return (
      <iframe className="aspect-video w-full rounded-2xl bg-ink" title={t.vidTitle} loading="lazy" allowFullScreen
        allow="encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin"
        src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}?rel=0`} />
    )
  }
  if (video?.hasFile) {
    return src ? <video className="aspect-video w-full rounded-2xl bg-ink" src={src} controls playsInline preload="metadata" aria-label={t.vidTitle} />
      : <div className="skeleton aspect-video w-full" aria-busy="true" aria-label={t.loading} />
  }
  return null
}

export function VideoPicker({ exerciseId }) {
  const { t, tr } = useLang()
  const [video, setVideo] = useState(undefined)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let alive = true
    loadMine().then((list) => alive && setVideo(list.find((v) => v.exerciseId === exerciseId) ?? null))
    return () => { alive = false }
  }, [exerciseId])

  const run = async (fn) => {
    setBusy(true)
    try {
      const v = await fn()
      setVideo(v)
      loadMine(true)
      toast.success(v ? t.vidSaved : t.vidRemoved)
      setUrl('')
    } catch (err) {
      toast.error(tr(err.message))
    } finally {
      setBusy(false)
    }
  }
  const path = `/videos/${encodeURIComponent(exerciseId)}`
  const saveLink = (e) => { e.preventDefault(); run(async () => (await api(path, { method: 'PUT', body: { url } })).video) }
  const upload = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > MAX) return toast.error(t.vidTooBig)
    const form = new FormData()
    form.append('file', file)
    run(async () => (await api(`${path}/file`, { method: 'POST', body: form })).video)
  }
  const remove = () => run(async () => { await api(path, { method: 'DELETE' }); return null })

  if (video === undefined) return null
  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn-ghost self-start" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Film aria-hidden /> {video ? t.vidEdit : t.vidAdd}
      </button>
      {open && (
        <div className="flex animate-fade-up flex-col gap-3 rounded-2xl bg-paper p-4">
          <p className="text-xs text-muted">{t.vidHelp}</p>
          {video && <VideoPlayer video={video} />}
          <form onSubmit={saveLink} className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor={`yt-${exerciseId}`}>{t.vidLink}</label>
            <input id={`yt-${exerciseId}`} className="field-sm min-w-0 flex-1" type="url" dir="ltr" placeholder="https://youtu.be/…" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button className="btn-secondary" disabled={busy || !url.trim()}><Link2 aria-hidden /> {t.vidLink}</button>
          </form>
          <div className="flex flex-wrap gap-2">
            <label className={`btn-secondary cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
              {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <Upload aria-hidden />} {t.vidUpload}
              <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" onChange={upload} disabled={busy} />
            </label>
            {video && <button type="button" className="btn-danger" onClick={remove} disabled={busy}><Trash2 aria-hidden /> {t.vidRemove}</button>}
          </div>
        </div>
      )}
    </div>
  )
}
