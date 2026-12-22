// =============================================================================
// main.jsx — the very first file the browser runs. It mounts the React app
// into <div id="root"> in index.html and wraps it with app-wide helpers.
// =============================================================================

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css' // Tailwind styles
import App from './App.jsx'
import { loadLegal } from './legal/LegalPage'
import { POLICY_PAGES } from './seo/paths'
import { BrowserRouter } from 'react-router'
import { Toaster } from "react-hot-toast"
import AuthProvider from './auth/AuthProvider.jsx'
import { LanguageProvider } from './i18n/AppLanguage.jsx'

const root = document.getElementById('root')
// A policy page's text is already on screen (seo/prerender.jsx). Load its code
// before React takes over, or the text would vanish until the code arrives.
// (Not a top-level await: the policy code may share files with this one, and
// each would then wait for the other.)
const ready = root.hasAttribute('data-static') && window.location.pathname in POLICY_PAGES
  ? loadLegal().catch(() => {}) // offline: the app shows what it can
  : null

const start = () => createRoot(root).render(
  // StrictMode: extra checks during development only (no effect in production)
  <StrictMode>
    {/* BrowserRouter: lets the app show different pages for different URLs */}
    <BrowserRouter>
      {/* LanguageProvider: the display language (English, French, Arabic) */}
      <LanguageProvider>
      {/* AuthProvider: makes "who is logged in" available everywhere */}
      <AuthProvider>
        <App />
        {/* Toaster: where pop-up notifications (toast.success(...)) appear */}
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              borderRadius: '9999px',
              padding: '10px 18px',
              fontSize: '16px',
              fontWeight: 500,
              color: '#ffffff',
              background: '#14323A',
              boxShadow: '0 22px 48px -20px rgb(20 50 58 / 0.55)',
            },
            success: { iconTheme: { primary: '#A8DCCF', secondary: '#14323A' } },
            error: { iconTheme: { primary: '#F28B8F', secondary: '#14323A' } },
          }}
        />
      </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  </StrictMode>,
)

if (ready) ready.then(start)
else start()
