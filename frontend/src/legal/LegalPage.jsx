// =============================================================================
// LegalPage.jsx — shows one policy page. Their text (all 8 languages) loads only
// when one is opened, keeping the app itself small.
// loadLegal() fetches it ahead: main.jsx does so when the page opened first is a
// policy page, whose text is already on screen (seo/prerender.jsx). It then shows
// at once, without the blank moment of a lazy page.
// =============================================================================

import { lazy, useState } from 'react'

let pages = null
export const loadLegal = () => import('./pages').then((m) => { pages = m; return m })

const LAZY = Object.fromEntries(['PrivacyPage', 'TermsPage', 'PricingPage', 'CookiesPage', 'AccessibilityPage']
  .map((name) => [name, lazy(() => loadLegal().then((m) => ({ default: m[name] })))]))

export default function LegalPage({ name }) {
  const [Page] = useState(() => pages?.[name] ?? LAZY[name]) // stays the same while open
  return <Page />
}
