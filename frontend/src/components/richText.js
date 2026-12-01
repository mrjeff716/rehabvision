// =============================================================================
// richText.js — reads the light Markdown the AI assistant writes (SupportChat.jsx).
// =============================================================================

// Lines -> blocks: { type: 'p', lines } or { type: 'ol'|'ul', items: [{ lines, sub }] }.
// Indented list lines become a sub-list of the item above; steps split by blank
// lines stay one numbered list.
export function parseRich(text) {
  const out = []
  let blank = true
  for (const raw of String(text).split('\n')) {
    if (!raw.trim()) { blank = true; continue }
    const last = out.at(-1)
    const m = raw.match(/^(\s*)(\d+[.)]|[-*•])\s+(.*)$/)
    if (m) {
      const type = /\d/.test(m[2]) ? 'ol' : 'ul'
      if (m[1].length >= 2 && last && last.type !== 'p') {
        const item = last.items.at(-1)
        ;(item.sub ??= { type, items: [] }).items.push(m[3])
      } else if (last?.type === type) last.items.push({ lines: [m[3]] })
      else out.push({ type, items: [{ lines: [m[3]] }] })
    } else {
      const line = raw.trim().replace(/^#+\s*/, '')
      if (!blank && last?.type === 'p') last.lines.push(line)
      else if (!blank && last) last.items.at(-1).lines.push(line) // continues a list item
      else out.push({ type: 'p', lines: [line] })
    }
    blank = false
  }
  return out
}
