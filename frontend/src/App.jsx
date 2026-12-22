// =============================================================================
// App.jsx — decides which page to show for each URL.
//   /          -> logged in: the patient or physio home page; visitors: the public website
//   /try       -> the public demo: own camera, or a sample session without one
//   /for-physiotherapists -> the page patients share with their physiotherapist
//   /login     -> log in
//   /register  -> create an account (?role=patient or ?role=physio skips the choice)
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
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import CheckEmailScreen from './components/CheckEmailScreen'
import StorageNotice from './components/StorageNotice'
import { useLang } from './i18n/AppLanguage'
import { loadSite } from './i18n/site'

// The logged-in app and the public website: each visitor downloads only the one they use
const HomePage = lazy(() => import('./pages/HomePage'))
const LandingPage = lazy(() => import('./pages/LandingPage'))
const TryPage = lazy(() => import('./pages/TryPage'))
const ForPhysiosPage = lazy(() => import('./pages/ForPhysiosPage'))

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

// Inside Suspense, so it runs once the page with that section is on screen
function ScrollToHash() {
  const { pathname, hash, key } = useLocation()
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView() }, [pathname, hash, key])
  return null
}

const App = () => {
  const { user, loading } = useAuth()
  const { pathname, search, hash } = useLocation()
  // "/login?next=demo" (from a demo link): a physio lands on the demo after logging in or signing up.
  // Only this one place is allowed, so the address can't send people anywhere else.
  const afterAuth = new URLSearchParams(search).get('next') === 'demo' && user?.role === 'physio' ? '/demo' : '/'
  const { t, lang } = useLang()
  // Fetch the public website's text at the same time as its page, not after it (cached)
  if (pathname === '/' ? !user && !loading : ['/try', '/for-physiotherapists'].includes(pathname)) loadSite(lang)

  // Each page gets its own tab title, and a new page starts at the top
  useEffect(() => {
    document.title = t.titles[pathname] ? `${t.titles[pathname]} · RehabVision` : pathname === '/' && !loading && !user ? t.pub.home : 'RehabVision'
  }, [pathname, t, user, loading])

  // ...unless the link names a section ("/#pricing"): ScrollToHash below handles those
  useEffect(() => { if (!hash) window.scrollTo(0, 0) }, [pathname, hash])

  // While checking a saved login, show a spinner (avoids a flash of the login page)
  const spinner = (
    <p role="status" className="grid min-h-screen place-items-center">
      <span className="flex items-center gap-3 text-sm font-semibold text-muted">
        <LoaderCircle aria-hidden className="h-5 w-5 animate-spin text-accent" /> {t.loading}
      </span>
    </p>
  )
  if (loading) return spinner

  return (
    <>
      <Suspense fallback={spinner}>
      <Routes>
        <Route path="/" element={user ? <HomePage /> : <LandingPage />} />
        {/* Patients: the Physiotherapists page and each physio's own profile page */}
        <Route path="/physios" element={!user ? <Navigate to="/login" replace /> : user.role === 'patient' ? <HomePage section="physios" /> : <Navigate to="/" replace />} />
        <Route path="/physios/:publicId" element={!user ? <Navigate to="/login" replace /> : user.role === 'patient' ? <HomePage section="physio" /> : <Navigate to="/" replace />} />
        <Route path="/demo" element={!user ? <Navigate to="/login?next=demo" replace /> : user.role !== 'physio' ? <Navigate to="/" replace /> : user.emailVerified === false ? <CheckEmailScreen /> : <DemoPage />} />
        <Route path="/try" element={<TryPage />} />
        <Route path="/for-physiotherapists" element={<ForPhysiosPage />} />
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
      <ScrollToHash />
      </Suspense>
      {/* not over the camera demo's controls: it shows on the next page instead */}
      {pathname !== '/try' && <StorageNotice />}
    </>
  )
}

export default App
