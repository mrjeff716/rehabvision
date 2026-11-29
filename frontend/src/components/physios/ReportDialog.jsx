// =============================================================================
// ReportDialog.jsx — "Report this note" (patients on a profile page, physios
// on their own notes). Optional reason; the review team decides on /admin.
//   const [openReport, reportDialog] = useReport('/directory/notes')
//   openReport(noteId) ... and render {reportDialog}
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Flag, LoaderCircle } from 'lucide-react'
import { api } from '../../api'
import { useLang } from '../../i18n/AppLanguage'

export default function useReport(basePath, onReported) {
  const { t, tr } = useLang()
  const [noteId, setNoteId] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ref = useRef(null)

  useEffect(() => { if (noteId) ref.current?.showModal() }, [noteId])

  const close = () => {
    ref.current?.close()
    setNoteId(null)
    setReason('')
    setError('')
  }

  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(`${basePath}/${noteId}/report`, { method: 'POST', body: { reason } })
      toast.success(t.reportSent)
      onReported?.(noteId)
      close()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const dialog = noteId && (
    <dialog ref={ref} className="dialog" aria-labelledby="report-title" onCancel={(e) => { e.preventDefault(); close() }}>
      <form onSubmit={send} className="flex flex-col gap-4 p-6">
        <h2 id="report-title" className="flex items-center gap-2 text-xl font-semibold"><Flag aria-hidden className="h-5 w-5 text-danger" /> {t.reportTitle}</h2>
        <p className="text-sm text-muted">{t.reportHelp}</p>
        <label className="field-label">
          {t.reportReason}
          <textarea className="field min-h-[6rem]" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} dir="auto" />
        </label>
        {error && <p role="alert" className="alert-error">{tr(error)}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={close}>{t.cancel}</button>
          <button className="btn-dark" disabled={busy}>{busy && <LoaderCircle aria-hidden className="animate-spin" />} {t.reportSend}</button>
        </div>
      </form>
    </dialog>
  )

  return [setNoteId, dialog]
}
