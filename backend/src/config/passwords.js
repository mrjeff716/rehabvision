// =============================================================================
// passwords.js — password hashing for the whole server (bcrypt, cost 10).
//
// Uses the native "bcrypt" package: C++, about twice as fast as pure
// JavaScript, and it runs outside the main thread, so other requests keep
// being answered while a password is checked (load test, Nov 2026: a login was
// the most expensive request on Render's small free instance).
// If the native package can't load (a host without a prebuilt binary), it
// falls back to "bcryptjs": pure JavaScript, slower, same hashes ($2a$/$2b$),
// so existing passwords keep working either way.
// =============================================================================

let lib
let native = true
try {
  lib = (await import('bcrypt')).default
} catch (e) {
  native = false
  lib = (await import('bcryptjs')).default
  console.warn(`Native bcrypt unavailable (${e.code ?? e.message}); using bcryptjs, which is slower.`)
}

export const usingNative = native
export const hash = (password, rounds) => lib.hash(password, rounds)
export const hashSync = (password, rounds) => lib.hashSync(password, rounds)
// A malformed stored hash counts as a wrong password, never as an error
export const compare = async (password, stored) => {
  try { return await lib.compare(password, stored) } catch { return false }
}
