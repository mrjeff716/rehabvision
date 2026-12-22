// =============================================================================
// AuthLayout.jsx — frame for log in, sign up and password pages: the public
// website's header and footer, the form card, and a panel beside it. Without an
// `aside` of its own a page gets the product photo, on wide screens only.
// =============================================================================

import SiteLayout from './site/SiteLayout'
import { SquatPhoto } from './site/HeroVisual'
import { useLang } from '../i18n/AppLanguage'

export default function AuthLayout({ children, aside }) {
  const { t } = useLang()
  return (
    <SiteLayout>
      <div id="content" className="auth-shell w-full">
        {children}
        {aside ?? (
          <aside aria-hidden className="auth-art">
            <SquatPhoto eager className="aspect-[1146/980]" />
            <p className="p-8 text-2xl font-semibold leading-snug">{t.pub.tagline}</p>
          </aside>
        )}
      </div>
    </SiteLayout>
  )
}
