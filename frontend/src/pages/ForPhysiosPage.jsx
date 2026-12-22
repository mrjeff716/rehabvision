// =============================================================================
// ForPhysiosPage.jsx — /for-physiotherapists: the page a patient or colleague
// shares with a physiotherapist. The sample workspace comes first, then what a
// physiotherapist needs to decide: pilot, price, verification, questions.
// =============================================================================

import { Link } from 'react-router'
import FaqSection from '../components/site/FaqSection'
import PilotSection from '../components/site/PilotSection'
import PricingSection from '../components/site/PricingSection'
import { Verification } from '../components/site/PrivacySection'
import SiteLayout from '../components/site/SiteLayout'
import TherapistPreview from '../components/site/TherapistPreview'
import { useSite } from '../i18n/site'
import { useLang } from '../i18n/AppLanguage'

export default function ForPhysiosPage() {
  const { t } = useLang()
  const { physioPage, hero, ws } = useSite()
  return (
    <SiteLayout>
      <main id="content">
        <div className="site-wrap pt-10 lg:pt-16">
          <h1 className="site-h1 max-w-4xl">{physioPage.title}</h1>
          <p className="site-lead mt-5">{physioPage.text}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/register?role=physio" className="btn-primary btn-lg whitespace-normal">{ws.create}</Link>
            <Link to="/try" className="btn-secondary btn-lg whitespace-normal">{hero.cta}</Link>
          </div>
        </div>
        <TherapistPreview intro={false} />
        <PilotSection />
        <PricingSection />
        <div id="trust" className="site-wrap py-14"><Verification /><Link to="/privacy" className="link mt-4 inline-block py-1">{t.linkPrivacy}</Link></div>
        <div className="border-t border-ink/10"><FaqSection only="physios" /></div>
      </main>
    </SiteLayout>
  )
}
