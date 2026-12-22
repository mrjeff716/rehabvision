// =============================================================================
// JoinInvite.jsx — the link a physio shares: /join/K7QM-29XH. Remembers the
// code on this device and goes to the patient's home (or to sign-up first);
// PatientHome then shows "Join <physio>?" for the patient to confirm.
// =============================================================================

import { Navigate, useParams } from 'react-router'
import { useAuth } from '../auth/authContext'

export const INVITE_KEY = 'pendingInvite'

export default function JoinInvite() {
  const { code } = useParams()
  const { user } = useAuth()
  try { sessionStorage.setItem(INVITE_KEY, String(code ?? '').slice(0, 20)) } catch { /* storage blocked: they can type the code */ }
  if (!user) return <Navigate to="/register?role=patient" replace />
  return <Navigate to="/" replace />
}
