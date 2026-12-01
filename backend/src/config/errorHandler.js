// =============================================================================
// errorHandler.js — the one place unexpected errors end up (Express error
// middleware). A client mistake (bad JSON, a body over the size cap, the wrong
// encoding) gets its own 4xx and a short message; anything else is logged on
// the server and answered with a generic 500, so internals never leak out.
// =============================================================================

// body-parser tags its own errors with a `type` and an http `status`, and sets
// `expose: true` when the status is a safe-to-show 4xx (bad/too-large request).
export function errorHandler(err, _req, res, _next) {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' })
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' })
  if (err.expose && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: 'Invalid request' })
  }
  console.error(err)
  res.status(500).json({ error: 'Something went wrong on the server' })
}
