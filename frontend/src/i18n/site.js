// =============================================================================
// site.js — the public website's longer text, one file per language
// (site/<code>.js), downloaded only for the language being read and only on
// the public pages, so the rest of the app stays light.
//   const s = useSite()   // suspends until the language's text is here
// Short text that every page needs (menu, footer, sign-up) is in public.js.
// =============================================================================

import { use, useDeferredValue } from 'react'
import { useLang } from './AppLanguage'

const FILES = {
  en: () => import('./site/en.js'),
  fr: () => import('./site/fr.js'),
  ar: () => import('./site/ar.js'),
  hyw: () => import('./site/hyw.js'),
  es: () => import('./site/es.js'),
  de: () => import('./site/de.js'),
  it: () => import('./site/it.js'),
  tr: () => import('./site/tr.js'),
}

const loading = {}
const ready = {} // already here: shown at once, with no waiting moment
// A language that can't be downloaded falls back to English
export const loadSite = (lang) => (loading[lang] ??= FILES[lang]().catch(() => FILES.en()).then((m) => (ready[lang] = m.default)))

export function useSite() {
  const { lang } = useLang()
  // deferred: switching language keeps the page on screen while the new text downloads
  const shown = useDeferredValue(lang)
  return ready[shown] ?? use(loadSite(shown))
}
