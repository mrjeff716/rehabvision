// =============================================================================
// WebcamCapture.jsx — take a document photo with a laptop's webcam.
// A file input's `capture` only opens the camera on phones; on a computer it
// shows a file picker, so the "selfie holding your ID" step was impossible
// without a phone. Live preview -> capture -> retake or use. The photo goes
// through DocCapture's normal upload (onUse gets a JPEG Blob).
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { Camera, Check, RotateCcw, X } from 'lucide-react'
import { useLang } from '../i18n/AppLanguage'

// Computers only: phones already open their camera from the file input
export const canUseWebcam = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.matchMedia('(pointer: fine)').matches

const camError = (e, t) =>
  e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? t.camDenied
    : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? t.camMissing
      : t.camFailed

export default function WebcamCapture({ label, selfie, onUse, onClose }) {
  const { t } = useLang()
  const videoRef = useRef(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [shot, setShot] = useState(null) // { blob, url } while reviewing the photo

  // Camera on while previewing, off while reviewing the photo or when closed
  useEffect(() => {
    if (shot) return
    let alive = true
    let stream
    setReady(false)
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: selfie ? 'user' : 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then((s) => {
        stream = s
        if (!alive) return s.getTracks().forEach((tr) => tr.stop())
        videoRef.current.srcObject = s
      })
      .catch((e) => { if (alive) setError(camError(e, t)) })
    return () => { alive = false; stream?.getTracks().forEach((tr) => tr.stop()) }
  }, [shot, selfie, t])

  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url) }, [shot])

  const capture = () => {
    const v = videoRef.current
    const canvas = document.createElement('canvas')
    canvas.width = v.videoWidth
    canvas.height = v.videoHeight
    canvas.getContext('2d').drawImage(v, 0, 0) // not mirrored: the ID's text stays readable
    canvas.toBlob((blob) => blob && setShot({ blob, url: URL.createObjectURL(blob) }), 'image/jpeg', 0.9)
  }

  return (
    <div role="group" aria-label={`${t.webcamPhoto}: ${label}`} className="flex flex-col gap-2">
      {error
        ? <p role="alert" className="alert-error">{error}</p>
        : shot
          ? <img src={shot.url} alt={t.webcamPreview} className="w-full rounded-xl" />
          : <video ref={videoRef} autoPlay playsInline muted onCanPlay={() => setReady(true)} aria-label={t.webcamLive}
              className={`aspect-video w-full rounded-xl bg-ink/90 object-cover ${selfie ? '-scale-x-100' : ''}`} />}
      <div className="flex flex-wrap gap-2">
        {!error && (shot
          ? <>
              <button type="button" className="btn-primary" onClick={() => onUse(shot.blob)}><Check aria-hidden /> {t.usePhoto}</button>
              <button type="button" className="btn-secondary" onClick={() => setShot(null)}><RotateCcw aria-hidden /> {t.retake}</button>
            </>
          : <button type="button" className="btn-primary" disabled={!ready} onClick={capture}><Camera aria-hidden /> {t.capturePhoto}</button>)}
        <button type="button" className="btn-secondary" onClick={onClose}><X aria-hidden /> {t.cancel}</button>
      </div>
    </div>
  )
}
