// =============================================================================
// demo.js — rules for demo access (/demo on the website).
// A physio asks for the demo from their normal account; the review team
// approves or declines it on the admin page. The demo itself runs in the
// browser with sample patients only: nothing a physio does there is saved on
// the server, so approval needs no verification or documents.
//   none -> pending (physio asks) -> approved | rejected (review team)
//   rejected -> pending (physio may ask again)
//   approved -> none (review team revokes)
// =============================================================================

export const DEMO_STATUSES = ['none', 'pending', 'approved', 'rejected']

export const demoStatus = (user) => user?.demo?.status ?? 'none'

// What the physio sees about their own request
export const demoView = (user) => ({
  status: demoStatus(user),
  requestedAt: user?.demo?.requestedAt ?? null,
  reviewedAt: user?.demo?.reviewedAt ?? null,
  note: user?.demo?.note ?? null,
})

// Can this physio ask now? Returns null, or the reason they can't.
export function requestProblem(user) {
  const status = demoStatus(user)
  if (status === 'pending') return 'Your demo request is already waiting for the review team'
  if (status === 'approved') return 'You already have demo access'
  return null
}

// The review team's decision. Returns { error } or { demo } (the new subdocument).
export function decide(user, decision, note, reviewer) {
  const status = demoStatus(user)
  const clean = typeof note === 'string' ? note.trim().slice(0, 500) : undefined
  if (decision === 'revoke') {
    if (status !== 'approved') return { error: 'Nothing to revoke' }
    return { demo: { status: 'none', requestedAt: undefined, reviewedAt: new Date(), reviewedBy: reviewer, note: clean } }
  }
  if (!['approve', 'reject'].includes(decision)) return { error: 'Invalid decision' }
  if (status !== 'pending') return { error: 'Nothing to review' }
  return {
    demo: {
      status: decision === 'approve' ? 'approved' : 'rejected',
      requestedAt: user.demo.requestedAt,
      reviewedAt: new Date(),
      reviewedBy: reviewer,
      note: clean,
    },
  }
}
