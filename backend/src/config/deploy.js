// =============================================================================
// deploy.js — settings that differ between running locally and hosting
// (backend on Render, website on Vercel).
//
// These are functions, not constants, because .env is loaded in server.js
// after the imports have already run.
// =============================================================================

const DEV_ORIGIN = 'http://localhost:5173'

// The website address(es) allowed to call this API, from CLIENT_ORIGIN.
// Several can be given, separated by commas, e.g.
//   CLIENT_ORIGIN=https://rehabvision.vercel.app,https://www.rehabvision.com
// A trailing "/" (or any path) is removed, because browsers send the origin
// without one.
//
// A domain and its "www." twin are always allowed together: the host
// redirects one to the other (rehabvision.org -> www.rehabvision.org), and the
// browser sends the address it lands on, so listing only one of them would
// block every request from the real site.
export function clientOrigins() {
  const listed = (process.env.CLIENT_ORIGIN || DEV_ORIGIN)
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean)
  const all = listed.flatMap((o) => [o, wwwTwin(o)]).filter(Boolean)
  return all.length ? [...new Set(all)] : [DEV_ORIGIN]
}

// "https://Example.org/" -> "https://example.org" (null if it isn't a web address)
function normalizeOrigin(value) {
  const s = value.trim()
  if (!s) return null
  try {
    const u = new URL(s)
    return /^https?:$/.test(u.protocol) ? u.origin : null
  } catch {
    return s.replace(/\/+$/, '') // not a full URL: keep it as written (old behaviour)
  }
}

// https://www.site.org <-> https://site.org. Only for a bare domain (two
// labels, e.g. rehabvision.org) and its www form: never for localhost, IP
// addresses or someone else's subdomains such as rehabvision.vercel.app.
function wwwTwin(origin) {
  let u
  try { u = new URL(origin) } catch { return null }
  const host = u.hostname
  if (/^[\d.]+$/.test(host) || host.includes(':')) return null // IP address
  const labels = host.split('.')
  if (labels[0] === 'www' && labels.length === 3) u.hostname = labels.slice(1).join('.')
  else if (labels.length === 2) u.hostname = `www.${host}`
  else return null
  return u.origin
}

// The public website, used in email links when nothing better is set.
export const SITE_URL = 'https://rehabvision.org'

// The address used to build links in emails (invoice, billing, password reset).
// SITE_URL in the environment wins; otherwise the first public address in
// CLIENT_ORIGIN. A local address (localhost, 127.0.0.1, any IP) is never put
// in an email: someone opening it on their own device can't reach it, so it
// falls back to the public website.
export function clientUrl() {
  const explicit = normalizeOrigin(process.env.SITE_URL || '')
  if (explicit && isPublicOrigin(explicit)) return explicit
  return clientOrigins().find(isPublicOrigin) ?? SITE_URL
}

function isPublicOrigin(origin) {
  let host
  try { host = new URL(origin).hostname } catch { return false }
  return host !== 'localhost' && !host.endsWith('.localhost') && !/^[\d.]+$/.test(host) && !host.includes(':') && !host.startsWith('[')
}

// Hosts like Render pass every request through their own proxy, so without
// this the server sees the proxy's address instead of the visitor's, and all
// visitors would share one rate-limit counter. Render sets RENDER=true and
// Vercel sets VERCEL=1 on their servers, so this turns on automatically
// there. TRUST_PROXY overrides it: "false", "true", or a number of proxies.
export function trustProxySetting() {
  const v = process.env.TRUST_PROXY?.trim()
  if (v) {
    if (v === 'true') return true
    if (v === 'false') return false
    if (/^\d+$/.test(v)) return Number(v)
    return v // e.g. "loopback" (see Express "trust proxy" docs)
  }
  return process.env.RENDER === 'true' || Boolean(process.env.VERCEL)
}
