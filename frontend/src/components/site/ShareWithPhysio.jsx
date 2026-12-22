// =============================================================================
// ShareWithPhysio.jsx — lets a patient tell their physiotherapist about
// RehabVision: an editable message plus the link to /for-physiotherapists,
// through WhatsApp, the phone's own share sheet, or copy. The link carries no
// identifier, and nothing about the visitor or a demo result is added.
// =============================================================================

import { useId, useState } from 'react'
import { MessageCircle, Share2 } from 'lucide-react'
import { useSite } from '../../i18n/site'
import CopyButton from './CopyButton'
import { SHARE_URL, whatsappLink } from './siteLogic'

export default function ShareWithPhysio({ Heading = 'h3' }) {
  const s = useSite().share
  const id = useId()
  const [typed, setTyped] = useState(null) // null: the ready-made message, in the page's language
  const message = typed ?? s.message

  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink/10 sm:p-7">
      <Heading className="text-2xl font-semibold">{s.title}</Heading>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-semibold">{s.label}</label>
        <textarea id={id} rows={5} maxLength={600} className="field text-base" value={message} onChange={(e) => setTyped(e.target.value)} />
      </div>
      <p className="text-sm text-muted">{s.link} <span dir="ltr" className="block break-all font-semibold text-ink">{SHARE_URL}</span></p>
      <div className="flex flex-wrap gap-2">
        <a className="btn-primary whitespace-normal" href={whatsappLink(message)} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden /> {s.whatsapp}</a>
        <CopyButton text={SHARE_URL} label={s.copy} done={s.copied} failed={s.copyFailed} />
        {typeof navigator.share === 'function' && (
          <button type="button" className="btn-secondary whitespace-normal"
            onClick={() => navigator.share({ text: message.trim(), url: SHARE_URL }).catch(() => { /* closed without sharing */ })}>
            <Share2 aria-hidden /> {s.more}
          </button>
        )}
      </div>
      <p className="text-sm text-muted">{s.note}</p>
    </div>
  )
}
