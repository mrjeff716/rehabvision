// =============================================================================
// LegalLayout.jsx — shared frame for the policy pages: the public website's
// header, title, "last updated" date, footer. Uses the app's language setting.
// =============================================================================

import SiteLayout from '../components/site/SiteLayout'
import { BUSINESS } from './business'
import { useLang } from '../i18n/AppLanguage'

const LegalLayout = ({ title, children }) => {
  const { t, locale } = useLang()
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' })
    .format(new Date(`${BUSINESS.lastUpdated}T00:00:00Z`))

  return (
    <SiteLayout>
      <main id="content" className="mx-auto w-full max-w-3xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
        <h1 className="mb-2 break-words text-4xl font-semibold [hyphens:auto] sm:text-5xl">{title}</h1>
        <p className="mb-8 text-sm text-muted">{t.lastUpdated} {date}</p>
        <div className="prose-legal">{children}</div>
      </main>
    </SiteLayout>
  )
}

export default LegalLayout
