// =============================================================================
// prerender.jsx — runs only at build time (vite.config.js). It turns the public
// pages into ready HTML, so search engines and AI crawlers that don't run
// JavaScript can read them, and visitors see the page before the app loads.
// In the browser, React then replaces that HTML with the live page.
// =============================================================================

import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router'
import { AuthContext } from '../auth/authContext'
import { APP_LANGS, LanguageProvider } from '../i18n/AppLanguage'
import { uiStrings } from '../i18n/ui'
import { BUSINESS } from '../legal/business'
import * as Legal from '../legal/pages'
import LandingPage from '../pages/LandingPage'
import { hreflang, llmsTxt, structuredData } from './facts'
import { homePath, POLICY_PAGES, SITE } from './paths'

const POLICY_COMPONENTS = {
  '/pricing': Legal.PricingPage, '/privacy': Legal.PrivacyPage, '/terms': Legal.TermsPage,
  '/cookies': Legal.CookiesPage, '/accessibility': Legal.AccessibilityPage,
}

const render = (path, lang, Page) => renderToStaticMarkup(
  <StaticRouter location={path}>
    <LanguageProvider initial={lang}>
      <AuthContext.Provider value={{ user: null, loading: false }}><Page /></AuthContext.Provider>
    </LanguageProvider>
  </StaticRouter>,
)

const homes = () => APP_LANGS.map(({ code, dir }) => {
  const t = uiStrings(code)
  return { path: homePath(code), lang: code, dir, title: `${t.titles['/']} · RehabVision`, description: t.metaDesc, home: true, body: render(homePath(code), code, LandingPage) }
})

const policies = () => Object.entries(POLICY_PAGES).map(([path, [title, description]]) => (
  { path, lang: 'en', dir: 'ltr', title, description, body: render(path, 'en', POLICY_COMPONENTS[path]) }
))

// Every home page lists all its language versions, itself included
const alternates = [
  ...APP_LANGS.map(({ code }) => [hreflang(code), `${SITE}${homePath(code)}`]),
  ['x-default', `${SITE}/`],
]

export default function prerender() {
  const pages = [...homes(), ...policies()]
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${SITE}${p.path}</loc>${p.home ? '' : `<lastmod>${BUSINESS.lastUpdated}</lastmod>`}</url>`).join('\n')}
</urlset>
`
  return { pages, alternates, sitemap, llms: llmsTxt(), jsonLd: JSON.stringify(structuredData()).replace(/</g, '\\u003c') }
}
