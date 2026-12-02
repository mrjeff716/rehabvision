// =============================================================================
// speechGate.js — decides whether the exercise coach may speak right now, so
// the patient isn't talked at non-stop.
//   - Warnings ("step back so I can see all of you", "don't go past your
//     limit") are said at most once every 7.5 seconds each, however long the
//     problem lasts. The warning stays on screen in the meantime.
//   - Nothing is said within 2.5 seconds of the last message, so messages
//     never cut each other off...
//   - ...except `force` (e.g. "you finished all your reps"), which always speaks.
// Pure (time is passed in), so it can be tested without a browser.
// =============================================================================

export const WARNING_KEYS = ['notVisible', 'tooFar']
export const WARNING_REPEAT_MS = 7500
export const MIN_GAP_MS = 2500

export function makeSpeechGate({ repeatMs = WARNING_REPEAT_MS, gapMs = MIN_GAP_MS } = {}) {
  let lastAny = -Infinity       // when anything was last said
  const lastByKey = new Map()   // when each warning was last said

  // Returns true if `key` may be spoken at time `now` (ms), and records it
  return (key, now, force = false) => {
    if (!force) {
      if (now - lastAny < gapMs) return false
      if (WARNING_KEYS.includes(key) && now - (lastByKey.get(key) ?? -Infinity) < repeatMs) return false
    }
    lastAny = now
    lastByKey.set(key, now)
    return true
  }
}
