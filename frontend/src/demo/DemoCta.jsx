// =============================================================================
// DemoCta.jsx — the card on the physio's dashboard that leads to /demo,
// worded by the physio's demo status (not asked yet, waiting, approved).
// =============================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CircleCheck, FlaskConical } from 'lucide-react'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'

export default function DemoCta() {
  const { t } = useLang()
  const [demo, setDemo] = useState(null)
  useEffect(() => { api('/demo').then((d) => setDemo(d.demo)).catch(() => {}) }, [])
  if (!demo) return null
  const approved = demo.status === 'approved'
  return (
    <Link to="/demo" className="card card-hover flex items-center gap-4 p-5 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-accent">
      <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-tint text-amber-ink">
        {approved ? <CircleCheck className="h-6 w-6" /> : <FlaskConical className="h-6 w-6" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold">{approved ? t.demoCtaApproved : t.demoCtaTitle}</span>
        <span className="block text-sm text-muted">{demo.status === 'pending' ? t.demoCtaPending : t.demoCtaText}</span>
      </span>
    </Link>
  )
}
