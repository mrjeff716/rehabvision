// =============================================================================
// PublicFooter.jsx — the footer of the public pages: grouped links, the one
// contact address and the medical note. (The app's own pages keep SiteFooter.)
// =============================================================================

import { Link } from 'react-router'
import { useAuth } from '../../auth/authContext'
import { BUSINESS } from '../../legal/business'
import { useLang } from '../../i18n/AppLanguage'

export default function PublicFooter() {
  const { t } = useLang()
  const { user } = useAuth()
  const p = t.pub
  const legal = [['/privacy', t.linkPrivacy], ['/terms', t.linkTerms], ['/pricing', t.linkPricing], ['/cookies', t.linkCookies], ['/accessibility', t.linkAccessibility]]
  // Logged in, "/" is the app itself, so links into the home page's sections would lead nowhere
  const groups = user ? [[p.footSupport, legal]] : [
    [p.footProduct, [['/#how', p.how], ['/try', p.demo], ['/for-physiotherapists', p.preview], ['/#pricing', p.pricing]]],
    [p.footCompany, [['/#about', p.about], ['/#pilot', p.pilot]]],
    [p.footSupport, [['/#faq', p.faq], ...legal]],
  ]
  return (
    <footer className="mt-auto bg-ink text-white">
      <div className="site-wrap grid grid-cols-2 gap-x-6 gap-y-8 pb-8 pt-12 sm:gap-10 lg:grid-cols-[1.5fr_1fr_1fr_1.3fr]">
        <div className="max-w-xs max-lg:col-span-full">
          <p className="text-lg font-semibold tracking-tight" dir="ltr">RehabVision</p>
          <p className="mt-2 text-sm text-white/75">{p.tagline}</p>
          <p className="mt-5 text-sm text-white/75">{t.contact}<br />
            <a href={`mailto:${BUSINESS.email}`} dir="ltr" className="site-foot-link break-all text-white">{BUSINESS.email}</a>
          </p>
        </div>
        {groups.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2 className="text-sm font-semibold text-white">{title}</h2>
            <ul className="mt-2">
              {links.map(([to, label]) => <li key={to}><Link to={to} className="site-foot-link">{label}</Link></li>)}
            </ul>
          </nav>
        ))}
        <p className="border-t border-white/15 pt-6 text-sm text-white/75 col-span-full">{BUSINESS.name} · {t.country}. {t.footerNote}</p>
      </div>
    </footer>
  )
}
