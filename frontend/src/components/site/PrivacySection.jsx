// PrivacySection.jsx — what stays on the device, who decides, who connects, and
// how physiotherapists are verified (details on demand). Matches /privacy.

import { Link } from 'react-router'
import { useSite } from '../../i18n/site'

export function Verification() {
  const s = useSite().privacy
  return (
    <div className="grid gap-x-10 gap-y-3 lg:grid-cols-[1fr_2fr]">
      <h3 className="text-xl font-semibold">{s.verifyTitle}</h3>
      <div>
        <p className="max-w-[60ch] text-muted">{s.verifyText}</p>
        <details className="mt-2">
          <summary className="py-2">{s.verifyMore}</summary>
          <ul className="mt-2 flex max-w-[65ch] list-disc flex-col gap-2 ps-6 text-muted">
            {s.verifyList.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </details>
      </div>
    </div>
  )
}

export default function PrivacySection() {
  const s = useSite().privacy
  return (
    <section id="trust" className="site-section">
      <div className="site-wrap">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <h2 className="site-h2">{s.title}</h2>
          <Link to="/privacy" className="link inline-block py-1">{s.policy}</Link>
        </div>
        <dl className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-3">
          {s.points.map(([title, text]) => (
            <div key={title} className="border-t-2 border-ink pt-4">
              <dt className="text-xl font-semibold">{title}</dt>
              <dd className="mt-2 text-muted">{text}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-10 border-t border-ink/15 pt-6"><Verification /></div>
      </div>
    </section>
  )
}
