// SiteLayout.jsx — frame of every public page: skip link, header, footer. The
// `site` class carries the public website's own styles (index.css), so nothing
// here changes how the app itself looks.

import { useLang } from '../../i18n/AppLanguage'
import PublicFooter from './PublicFooter'
import SiteHeader from './SiteHeader'

export default function SiteLayout({ children }) {
  const { t } = useLang()
  return (
    <div className="site">
      <a href="#content" className="skip-link">{t.skip}</a>
      <SiteHeader />
      {children}
      <PublicFooter />
    </div>
  )
}
