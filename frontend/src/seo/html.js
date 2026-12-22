// =============================================================================
// html.js — turns the built index.html into each public page's own file
// (used by vite.config.js after the build). Every replacement must match exactly
// once, so a change to index.html's head fails the build instead of the SEO.
// =============================================================================

import { HOME_LANGS } from './paths.js'

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function swap(html, pattern, text) {
  const found = html.match(new RegExp(pattern.source, 'g'))?.length ?? 0
  if (found !== 1) throw new Error(`seo/html.js: expected ${pattern} once in index.html, found it ${found} times`)
  return html.replace(pattern, () => text)
}

const TITLE = /<title>[^<]*<\/title>/
const CANONICAL = /<link rel="canonical" href="[^"]*" \/>/
const ROOT = /<div id="root"><\/div>/
const LANG = /<html lang="en">/
const meta = (name) => new RegExp(`<meta ${name} content="[^"]*" />`)
const setMeta = (html, name, value) => swap(html, meta(name), `<meta ${name} content="${esc(value)}" />`)

// The ready HTML is for visitors who will see exactly this page. Someone who is
// logged in, reads the site in another language, or opens /try?mode=sample gets the empty page first
// (as before) instead of a flash of the wrong one. Keep in step with
// AppLanguage.jsx initialLang() and api.js TOKEN_KEY.
const keepOrClear = (fixedLang) => `<script>
      (function () {
        var root = document.getElementById('root'), keep = false
        try {
          var langs = ${JSON.stringify(HOME_LANGS)}, saved = localStorage.getItem('appLanguage')
          var own = (navigator.language || 'en').toLowerCase().slice(0, 2)
          if (own === 'hy') own = 'hyw'
          var lang = langs.indexOf(saved) >= 0 ? saved : langs.indexOf(own) >= 0 ? own : 'en'
          keep = !localStorage.getItem('authToken') && location.search.indexOf('mode=') < 0 && (${Boolean(fixedLang)} || lang === 'en')
        } catch (e) { keep = false }
        if (!keep) { root.textContent = ''; root.removeAttribute('data-static') }
      })()
    </script>`

export function pageHtml(html, { url, path, lang, dir, title, description, body, home, alternates, jsonLd }) {
  const links = home ? alternates.map(([code, href]) => `\n    <link rel="alternate" hreflang="${code}" href="${href}" />`).join('') : ''
  let out = swap(html, LANG, `<html lang="${lang}" dir="${dir}">`)
  out = swap(out, TITLE, `<title>${esc(title)}</title>`)
  out = setMeta(out, 'name="description"', description)
  out = setMeta(out, 'property="og:title"', title)
  out = setMeta(out, 'property="og:description"', description)
  out = setMeta(out, 'property="og:url"', url)
  out = swap(out, CANONICAL, `<link rel="canonical" href="${url}" />${links}`)
  out = swap(out, /<\/head>/, `  <script type="application/ld+json">${jsonLd}</script>\n  </head>`)
  return swap(out, ROOT, `<div id="root" data-static>${body}</div>\n    ${keepOrClear(home && path !== '/')}`)
}

const NOINDEX = '<meta name="robots" content="noindex" />'

// Login, dashboard, invites, …: nothing to list in search results
export const appShellHtml = (html) => swap(swap(html, TITLE, '<title>RehabVision</title>'), CANONICAL, NOINDEX)

export function notFoundHtml(html) {
  let out = swap(swap(html, TITLE, '<title>Page not found · RehabVision</title>'), CANONICAL, NOINDEX)
  out = out.replace(/\s*<script type="module"[^>]*><\/script>|\s*<link rel="modulepreload"[^>]*>/g, '')
  return swap(out, ROOT, `<main class="mx-auto flex max-w-xl flex-col items-start gap-6 px-4 py-20 sm:px-6">
      <img src="/logo-mark.png" alt="RehabVision" width="56" height="56" />
      <h1 class="text-4xl font-semibold">Page not found</h1>
      <p class="text-lg text-muted">This address doesn’t exist on RehabVision.<br /><span lang="fr">Cette page n’existe pas.</span><br /><span lang="ar" dir="rtl">هذه الصفحة غير موجودة.</span></p>
      <a class="btn-primary btn-lg" href="/">RehabVision</a>
    </main>`)
}
