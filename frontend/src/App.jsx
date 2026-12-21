// =============================================================================
// App.jsx — decides which page to show for each URL.
//   /          -> logged in: the patient or physio home page; visitors: the public website
//   /login     -> log in
//   /register  -> create an account
//   /forgot-password -> ask for a password reset email
//   /reset-password?token=... -> choose a new password (link from that email)
//   /verify-email?token=...   -> confirm the email address (link from the sign-up email)
//   /privacy, /terms, /pricing, /cookies, /accessibility -> policy pages (open to everyone)
//   /physios            -> patients: the Physiotherapists page (search, filters, featured)
//   /physios/PT-XXXXXX  -> patients: one physiotherapist's profile page
//   /demo               -> physios: the demo with sample patients (after the review team approves it)
// =============================================================================

import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import JoinInvite from './components/JoinInvite'
import { LoaderCircle } from 'lucide-react'
import { useAuth } from './auth/authContext'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import HomePage from './pages/HomePage'
import LandingPage from './pages/LandingPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import CheckEmailScreen from './components/CheckEmailScreen'
import StorageNotice from './components/StorageNotice'
import { useLang } from './i18n/AppLanguage'

// Policy pages (all three languages) load only when opened, keeping the app itself small
const legal = (name) => lazy(() => import('./legal/pages').then((m) => ({ default: m[name] })))
const PrivacyPage = legal('PrivacyPage')
const TermsPage = legal('TermsPage')
const PricingPage = legal('PricingPage')
const CookiesPage = legal('CookiesPage')
const AccessibilityPage = legal('AccessibilityPage')
// The review team's page: separate sign-in, loaded only when opened
const AdminPage = lazy(() => import('./pages/AdminPage'))
// The physio's demo (sample patients, tips), loaded only when opened
const DemoPage = lazy(() => import('./pages/DemoPage'))

const App = () => {
  const { user, loading } = useAuth()
  const { pathname, search } = useLocation()
  // "/login?next=demo" (from a demo link): a physio lands on the demo after logging in or signing up.
  // Only this one place is allowed, so the address can't send people anywhere else.
  const afterAuth = new URLSearchParams(search).get('next') === 'demo' && user?.role === 'physio' ? '/demo' : '/'
  const { t } = useLang()

  // Each page gets its own tab title, and a new page starts at the top
  useEffect(() => {
    document.title = t.titles[pathname] ? `${t.titles[pathname]} · RehabVision` : 'RehabVision'
  }, [pathname, t])

  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  // While checking a saved login, show a spinner (avoids a flash of the login page)
  if (loading) {
    return (
      <p role="status" className="grid min-h-screen place-items-center">
        <span className="flex items-center gap-3 text-sm font-semibold text-muted">
          <LoaderCircle aria-hidden className="h-5 w-5 animate-spin text-accent" /> {t.loading}
        </span>
      </p>
    )
  }

  return (
    <>
      <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={user ? <HomePage /> : <LandingPage />} />
        {/* Patients: the Physiotherapists page and each physio's own profile page */}
        <Route path="/physios" element={!user ? <Navigate to="/login" replace /> : user.role === 'patient' ? <HomePage section="physios" /> : <Navigate to="/" replace />} />
        <Route path="/physios/:publicId" element={!user ? <Navigate to="/login" replace /> : user.role === 'patient' ? <HomePage section="physio" /> : <Navigate to="/" replace />} />
        <Route path="/demo" element={!user ? <Navigate to="/login?next=demo" replace /> : user.role !== 'physio' ? <Navigate to="/" replace /> : user.emailVerified === false ? <CheckEmailScreen /> : <DemoPage />} />
        <Route path="/join/:code" element={<JoinInvite />} />
        <Route path="/login" element={user ? <Navigate to={afterAuth} replace /> : <LoginPage />} />
        <Route path="/register" element={user ? <Navigate to={afterAuth} replace /> : <RegisterPage />} />
        <Route path="/forgot-password" element={user ? <Navigate to="/" replace /> : <ForgotPasswordPage />} />
        <Route path="/reset-password" element={user ? <Navigate to="/" replace /> : <ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/cookies" element={<CookiesPage />} />
        <Route path="/accessibility" element={<AccessibilityPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      <StorageNotice />
    </>
  )
}

export default App
