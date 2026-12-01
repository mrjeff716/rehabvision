// =============================================================================
// security.js — HTTP security headers for the whole API (helmet), plus a
// lock-down for the routes that stream uploaded files back to the browser.
//
// This API only ever returns JSON or a file (an image, a PDF, a video). It
// never serves its own HTML, so the strictest Content-Security-Policy is safe:
// nothing is allowed to load, and nothing may frame a response. That turns off
// clickjacking, and stops an uploaded PDF from running script or being framed.
// =============================================================================

import helmet from 'helmet'

export const securityHeaders = helmet({
  // The API loads no resources of its own; deny everything, and let nothing
  // put an API response in a frame (clickjacking / UI-redress protection).
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      'default-src': ["'none'"],
      'frame-ancestors': ["'none'"],
      'base-uri': ["'none'"],
      'form-action': ["'none'"],
    },
  },
  // Profile photos are loaded as <img> from the website on another domain, and
  // each file route sets its own policy, so don't force one globally here.
  crossOriginResourcePolicy: false,
  // HSTS is sent only over HTTPS (Render), so browsers refuse plain HTTP next time.
  hsts: { maxAge: 15552000, includeSubDomains: true },
  // X-Frame-Options: DENY as well, for browsers that ignore frame-ancestors.
  frameguard: { action: 'deny' },
  referrerPolicy: { policy: 'no-referrer' },
})

// For a route that streams an uploaded file (docs, videos): even though the
// type is checked on upload, serve it as inert — no scripts, no framing, no
// MIME sniffing — so it can never run as a page from the API's own origin.
export function lockDownFileResponse(res) {
  res.set({
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
  })
}
