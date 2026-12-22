// The public pages' files and addresses stay in step with the app.
// Run: cd frontend && npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { appShellHtml, notFoundHtml, pageHtml } from './html.js'
import { HOME_LANGS, homePath, langOfPath, POLICY_PAGES, SITE_PAGES } from './paths.js'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const index = read('../../index.html')

test('every app route is a public page or is in vercel.json, else it would be a 404 online', () => {
  const routes = [...read('../App.jsx').matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '/' && p !== '*')
  const rewrites = JSON.parse(read('../../vercel.json')).rewrites.map((r) => r.source)
  assert.ok(routes.length > 10)
  assert.deepEqual(routes.filter((p) => !(p in POLICY_PAGES || p in SITE_PAGES)).sort(), [...rewrites].sort())
})

test('language addresses', () => {
  for (const lang of HOME_LANGS) assert.equal(langOfPath(homePath(lang)), lang === 'en' ? null : lang)
  assert.equal(langOfPath('/pricing'), null)
  assert.equal(langOfPath('/en'), null)
  assert.match(read('../i18n/AppLanguage.jsx'), new RegExp(HOME_LANGS.map((l) => `code: '${l}'[^]*`).join('')))
})

test('a public page gets its own head and body', () => {
  const page = { url: 'https://x.org/ar', path: '/ar', lang: 'ar', dir: 'rtl', title: 'A & "B"', description: 'costs $1 $& <b>', body: '<h1>$& hi</h1>', home: true, alternates: [['ar', 'https://x.org/ar']], jsonLd: '{}' }
  const out = pageHtml(index, page)
  assert.ok(out.includes('<html lang="ar" dir="rtl">'))
  assert.ok(out.includes('<title>A &amp; &quot;B&quot;</title>'))
  assert.ok(out.includes('content="costs $1 $&amp; &lt;b&gt;"'))
  assert.ok(out.includes('<link rel="canonical" href="https://x.org/ar" />'))
  assert.ok(out.includes('hreflang="ar"'))
  assert.ok(out.includes('<h1>$& hi</h1>'))
  assert.ok(!out.includes('noindex'))
})

test('app screens and the 404 page are not listed in search', () => {
  for (const out of [appShellHtml(index), notFoundHtml(index)]) {
    assert.ok(out.includes('content="noindex"'))
    assert.ok(!out.includes('rel="canonical"'))
  }
  assert.ok(appShellHtml(index).includes('<div id="root"></div>'))
})

test('the script that clears the ready HTML knows the real token key', () => {
  assert.ok(read('../api.js').includes('TOKEN_KEY = "authToken"'))
})
