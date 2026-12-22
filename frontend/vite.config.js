// =============================================================================
// vite.config.js — settings for Vite, the tool that runs the website in
// development (npm run dev) and bundles it for production (npm run build).
// =============================================================================

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const SITE = 'https://www.rehabvision.org'

// Public pages that get their own HTML file (dist/pricing.html, ...), so search
// engines and link previews see the right title and description before any
// JavaScript runs. Vercel serves /pricing from pricing.html (cleanUrls in vercel.json).
// Keep in step with public/sitemap.xml.
export const SEO_PAGES = {
  '/try': ['Try the live demo · RehabVision', 'See how RehabVision estimates movement and counts repetitions, with your own camera or a sample session. No account needed.'],
  '/for-physiotherapists': ['For physiotherapists · RehabVision', 'Set home exercise plans, review results between visits and see who may need you. Explore a sample workspace without an account.'],
  '/pricing': ['Pricing, cancellation and refunds · RehabVision', 'RehabVision is free for patients. See the plans for physiotherapists, how to cancel and how refunds work.'],
  '/privacy': ['Privacy policy · RehabVision', 'How RehabVision collects, uses and protects your data. Camera tracking runs on your device.'],
  '/terms': ['Terms of use · RehabVision', 'The terms for using RehabVision as a patient or a physiotherapist.'],
  '/cookies': ['Cookies and storage · RehabVision', 'What RehabVision stores in your browser and why.'],
  '/accessibility': ['Accessibility · RehabVision', 'RehabVision\'s accessibility statement.'],
}

// Rewrites the home page's head tags in the built index.html for one page
export const pageHtml = (html, path, [title, description]) => {
  const home = {
    title: /<title>[^<]*<\/title>/,
    desc: /(<meta (?:name="description"|property="og:description") content=")[^"]*"/g,
    ogTitle: /(<meta property="og:title" content=")[^"]*"/,
    url: /(<link rel="canonical" href="|<meta property="og:url" content=")[^"]*"/g,
  }
  const out = html
    .replace(home.title, `<title>${title}</title>`)
    .replace(home.desc, `$1${description}"`)
    .replace(home.ogTitle, `$1${title}"`)
    .replace(home.url, `$1${SITE}${path}"`)
  if (out.split(`${SITE}${path}"`).length !== 3 || !out.includes(`<title>${title}</title>`)) {
    throw new Error(`seoPages: index.html head tags changed, could not rewrite ${path}`)
  }
  return out
}

const seoPages = () => ({
  name: 'seo-pages',
  apply: 'build',
  closeBundle() {
    const dist = resolve(import.meta.dirname, 'dist')
    const html = readFileSync(resolve(dist, 'index.html'), 'utf8')
    for (const [path, meta] of Object.entries(SEO_PAGES)) {
      writeFileSync(resolve(dist, `${path.slice(1)}.html`), pageHtml(html, path, meta))
    }
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), seoPages()], // React/JSX support, and one HTML file per public page
  server: {
    // The website runs on port 5173 and the backend on port 5001.
    // This forwards any request starting with /api to the backend, so the
    // frontend code can simply call fetch("/api/sessions").
    proxy: {
      '/api': 'http://localhost:5001',
    },
  },
})
