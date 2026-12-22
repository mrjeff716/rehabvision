// =============================================================================
// AppLanguage.jsx — the app's display language (the same 8 languages as the
// exercise coach), shared by every screen and the policy pages.
//   const { t, lang, setLang, locale, tr } = useLang()
// The choice is remembered on this device ("appLanguage" in browser storage).
// First visit: the browser's language if supported, else English. The home page's
// own language addresses ("/ar", "/fr", …) always open in that language.
// Arabic switches the whole page to right-to-left.
// =============================================================================

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { ChevronDown, Globe } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'
import { homePath, langOfPath } from '../seo/paths'
import { uiStrings } from './ui'
import { translateError } from './errors'

export const APP_LANGS = [
  { code: 'en', label: 'English', locale: 'en-GB', dir: 'ltr' },
  { code: 'fr', label: 'Français', locale: 'fr-FR', dir: 'ltr' },
  // Western digits, as commonly used in Lebanon
  { code: 'ar', label: 'العربية', locale: 'ar-LB-u-nu-latn', dir: 'rtl' },
  // Western Armenian: browsers have no "hyw" date/number formats, so use Armenian
  { code: 'hyw', label: 'Արեւմտահայերէն', locale: 'hy-AM', dir: 'ltr' },
  { code: 'es', label: 'Español', locale: 'es-ES', dir: 'ltr' },
  { code: 'de', label: 'Deutsch', locale: 'de-DE', dir: 'ltr' },
  { code: 'it', label: 'Italiano', locale: 'it-IT', dir: 'ltr' },
  { code: 'tr', label: 'Türkçe', locale: 'tr-TR', dir: 'ltr' },
]

const KEY = 'appLanguage'
const isSupported = (code) => APP_LANGS.some((l) => l.code === code)

function initialLang() {
  const fromPath = langOfPath(window.location.pathname)
  if (fromPath) return fromPath
  try {
    const saved = localStorage.getItem(KEY)
    if (isSupported(saved)) return saved
  } catch { /* storage blocked: fall through */ }
  const browser = (navigator.language || 'en').toLowerCase()
  if (browser.startsWith('hy')) return 'hyw' // Armenian browsers get Western Armenian
  return isSupported(browser.slice(0, 2)) ? browser.slice(0, 2) : 'en'
}

const LangContext = createContext(null)

// initial: only for the build's ready-made pages (seo/prerender.jsx)
export function LanguageProvider({ children, initial }) {
  const [lang, setLangState] = useState(initial ?? initialLang)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const onLangHome = Boolean(langOfPath(pathname))
  const { locale, dir } = APP_LANGS.find((l) => l.code === lang)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = dir
  }, [lang, dir])

  const value = useMemo(() => {
    const t = uiStrings(lang)
    const setLang = (code) => {
      if (!isSupported(code)) return
      try { localStorage.setItem(KEY, code) } catch { /* ignore */ }
      setLangState(code)
      if (onLangHome) navigate(homePath(code), { replace: true }) // "/ar" must not show French
    }
    return { lang, setLang, locale, dir, t, tr: (message) => translateError(message, t) }
  }, [lang, locale, dir, onLangHome, navigate])

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export const useLang = () => useContext(LangContext)

// The language picker shown in headers. On phones it shrinks to a globe and
// a 2-letter code (EN, FR, AR…) so the header fits; the real dropdown lies
// invisibly on top, so a tap still opens the full list of language names.
export function LanguagePicker() {
  const { lang, setLang, t } = useLang()
  return (
    <label className="relative flex shrink-0 items-center gap-2 text-sm font-medium max-sm:overflow-hidden max-sm:rounded-xl">
      <span className="sr-only">{t.language}</span>
      <select className="field-sm peer w-auto cursor-pointer max-sm:absolute max-sm:inset-0 max-sm:z-10 max-sm:min-h-0 max-sm:opacity-0"
        value={lang} onChange={(e) => setLang(e.target.value)}>
        {APP_LANGS.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.label}</option>)}
      </select>
      <span aria-hidden dir="ltr"
        className="flex h-10 items-center gap-1 rounded-xl bg-white px-2.5 text-xs font-bold tracking-wide text-ink ring-1 ring-inset ring-ink/15 transition peer-hover:ring-ink/30 peer-focus-visible:ring-2 peer-focus-visible:ring-accent sm:hidden">
        <Globe className="h-4 w-4 text-muted" />
        {lang.slice(0, 2).toUpperCase()}
        <ChevronDown className="h-3.5 w-3.5 text-muted" />
      </span>
    </label>
  )
}
