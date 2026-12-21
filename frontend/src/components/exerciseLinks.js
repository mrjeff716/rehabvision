// =============================================================================
// exerciseLinks.js — how a resource link is shown (ExerciseResources.jsx).
// YouTube and Vimeo play inside the app (privacy-friendly players); any other
// https link opens in a new tab with its site name shown. Plain functions, tested.
// =============================================================================

// The player address for a YouTube or Vimeo link, or null
export function embedOf(url) {
  if (typeof url !== 'string' || url.length > 500) return null
  let u
  try { u = new URL(url.trim()) } catch { return null }
  if (u.protocol !== 'https:') return null
  const host = u.hostname.replace(/^(www\.|m\.)/, '')
  let yt = null
  if (host === 'youtu.be') yt = u.pathname.slice(1)
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    yt = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]
  }
  if (/^[\w-]{11}$/.test(yt ?? '')) return `https://www.youtube-nocookie.com/embed/${yt}?rel=0`
  const vimeo = host === 'vimeo.com' ? u.pathname.match(/^\/(\d{6,12})(?:\/|$)/)?.[1]
    : host === 'player.vimeo.com' ? u.pathname.match(/^\/video\/(\d{6,12})/)?.[1] : null
  return vimeo ? `https://player.vimeo.com/video/${vimeo}?dnt=1` : null
}

// "example.org" from a link, for "opens example.org"
export const siteOf = (url) => {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' }
}
