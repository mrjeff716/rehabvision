// =============================================================================
// PhotoCropper.jsx — the physio places their photo in a round frame (drag,
// arrow keys, zoom slider) and gets a 512×512 square image, made in the
// browser, so only a small file is uploaded. The server still checks it.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { useLang } from '../../i18n/AppLanguage'

const OUT = 512

// canvas -> Blob, WebP where the browser can make it, else JPEG
const toBlob = (canvas) => new Promise((resolve) => {
  canvas.toBlob((webp) => {
    if (webp && webp.type === 'image/webp') return resolve(webp)
    canvas.toBlob(resolve, 'image/jpeg', 0.88)
  }, 'image/webp', 0.88)
})

export default function PhotoCropper({ file, onCancel, onDone, busy }) {
  const { t } = useLang()
  const dialogRef = useRef(null)
  const frameRef = useRef(null)
  const [img, setImg] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [frame, setFrame] = useState(256)
  const drag = useRef(null)

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal()
    // a data URL (not an object URL): nothing to revoke, so no failed load when the effect re-runs
    let alive = true
    const reader = new FileReader()
    reader.onload = () => {
      if (!alive) return
      const image = new Image()
      image.onload = () => alive && setImg(image)
      image.src = reader.result
    }
    reader.readAsDataURL(file)
    return () => { alive = false }
  }, [file])

  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setFrame(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [img])

  // the image always covers the frame
  const base = img ? frame / Math.min(img.naturalWidth, img.naturalHeight) : 1
  const scale = base * zoom
  const w = img ? img.naturalWidth * scale : 0
  const h = img ? img.naturalHeight * scale : 0
  const clamp = (p) => ({
    x: Math.max(-(w - frame) / 2, Math.min((w - frame) / 2, p.x)),
    y: Math.max(-(h - frame) / 2, Math.min((h - frame) / 2, p.y)),
  })
  const at = clamp(pos)

  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX - at.x, y: e.clientY - at.y }
  }
  const move = (e) => { if (drag.current) setPos(clamp({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })) }
  const up = () => { drag.current = null }
  const key = (e) => {
    const step = e.shiftKey ? 30 : 10
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d) return
    e.preventDefault()
    setPos(clamp({ x: at.x + d[0], y: at.y + d[1] }))
  }

  const done = async () => {
    const canvas = document.createElement('canvas')
    canvas.width = OUT
    canvas.height = OUT
    const left = frame / 2 + at.x - w / 2
    const top = frame / 2 + at.y - h / 2
    const side = frame / scale
    canvas.getContext('2d').drawImage(img, -left / scale, -top / scale, side, side, 0, 0, OUT, OUT)
    onDone(await toBlob(canvas))
  }

  return (
    <dialog ref={dialogRef} className="dialog" aria-labelledby="crop-title" onCancel={(e) => { e.preventDefault(); onCancel() }}>
      <div className="flex flex-col gap-4 p-6">
        <h2 id="crop-title" className="text-xl font-semibold">{t.ppPhoto}</h2>
        <p className="text-sm text-muted">{t.ppPhotoCrop}</p>
        <div ref={frameRef} className="crop-frame" tabIndex={0} role="img" aria-label={t.ppPhotoCrop}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
          {img ? (
            <img src={img.src} alt="" draggable={false} className="absolute max-w-none select-none"
              style={{ width: w, height: h, left: frame / 2 + at.x - w / 2, top: frame / 2 + at.y - h / 2 }} />
          ) : <span className="skeleton absolute inset-0" />}
        </div>
        <label className="field-label">
          {t.ppZoom}
          <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="accent-accent" />
        </label>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onCancel}>{t.cancel}</button>
          <button type="button" className="btn-primary" onClick={done} disabled={!img || busy}>
            {busy && <LoaderCircle aria-hidden className="animate-spin" />} {t.ppPhotoUse}
          </button>
        </div>
      </div>
    </dialog>
  )
}
