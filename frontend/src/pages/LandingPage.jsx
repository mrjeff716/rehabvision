// =============================================================================
// LandingPage.jsx — the public website at "/" for visitors who aren't logged in.
// Product (business plan slide 3), a camera try-out in the hero, the physio demo, how it works, plans with a live price
// calculator (slides 4–6), physio verification (slide 9), financial aid
// (slide 7) and privacy. All text in en/fr/ar (i18n/pro.js).
// =============================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  Activity, ArrowRight, BadgeCheck, ClipboardList, FlaskConical, Globe2, HandHeart, Languages, Link2, LockKeyhole,
  ShieldCheck, Stethoscope, UsersRound,
} from 'lucide-react'
import SiteFooter from '../components/SiteFooter'
import TryItYourself from '../components/TryItYourself'
import { APP_LANGS, LanguagePicker, useLang } from '../i18n/AppLanguage'
import { PLANS, REGIONS, quote } from '../billing/pricing'
import { faqOf, hreflang } from '../seo/facts'
import { homePath } from '../seo/paths'

const FEATURE_ICONS = [UsersRound, ClipboardList, Activity, Stethoscope, Link2, Languages]
// (Financial aid is not in the calculator: its percentages are not public, only its criteria)

// Sections fade up as they scroll into view (visible straight away without JS
// or with reduced motion; see [data-reveal] in index.css)
function useReveal() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    const els = [...document.querySelectorAll('[data-reveal]')]
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.dataset.reveal = 'shown'
          io.unobserve(e.target)
        }
      }
    }, { rootMargin: '0px 0px -10% 0px' })
    for (const el of els) {
      if (el.getBoundingClientRect().top > window.innerHeight) {
        el.dataset.reveal = 'hidden'
        io.observe(el)
      }
    }
    return () => io.disconnect()
  }, [])
}

const money = (n) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`)

function PriceCalculator() {
  const { t } = useLang()
  const [plan, setPlan] = useState('starter')
  const [region, setRegion] = useState('mount_lebanon')
  const q = quote({ plan, region })

  return (
    <div className="panel flex flex-col gap-4 bg-ink text-white ring-0">
      <h3 className="text-xl font-semibold text-white">{t.calcTitle}</h3>
      <div className="segmented grid-cols-3 bg-white/10" role="radiogroup" aria-label={t.navPricing}>
        {Object.keys(PLANS).map((p) => (
          <button key={p} type="button" role="radio" aria-checked={plan === p} onClick={() => setPlan(p)}
            className={`relative z-10 min-h-[2.5rem] rounded-full text-sm font-semibold transition duration-300 ${plan === p ? 'bg-white text-ink shadow-soft' : 'text-white/75 hover:text-white'}`}>
            {t.plans[p]}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-white/80">
        {t.calcRegion}
        <select className="field-sm cursor-pointer" value={region} onChange={(e) => setRegion(e.target.value)}>
          {Object.keys(REGIONS).map((r) => <option key={r} value={r}>{t.regions[r]}</option>)}
        </select>
      </label>
      <div className="mt-1 flex items-end justify-between gap-3 rounded-2xl bg-white/10 px-4 py-3">
        <span className="text-sm text-white/80">
          {t.youPay}
          <span className="block text-xs text-white/60">−{q.discountPct}%</span>
        </span>
        <span key={q.monthly} className="animate-tick text-4xl font-semibold tabular-nums">
          {money(q.monthly)}<span className="text-base font-medium text-white/70">{t.perMonth}</span>
        </span>
      </div>
      <p className="text-xs leading-relaxed text-white/70">{t.discountRules} {t.annualNote}</p>
    </div>
  )
}

export default function LandingPage() {
  const { t, setLang } = useLang()
  useReveal()

  return (
    <>
      <a href="#content" className="skip-link">{t.skip}</a>
      <header className="app-header">
        <nav aria-label="RehabVision" className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5 text-lg font-semibold tracking-tight" dir="ltr">
            <img src="/logo-mark.png" alt="" className="h-9 w-9 shrink-0" /> <span className="max-[380px]:sr-only">RehabVision</span>
          </Link>
          <div className="hidden items-center gap-1 xl:flex">
            <a className="btn-ghost" href="#demo">{t.navDemo}</a>
            <Link className="btn-ghost" to="/demo">{t.physioDemoLink}</Link>
            <a className="btn-ghost" href="#features">{t.navFeatures}</a>
            <a className="btn-ghost" href="#how">{t.navHow}</a>
            <a className="btn-ghost" href="#pricing">{t.navPricing}</a>
            <a className="btn-ghost" href="#trust">{t.navTrust}</a>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <LanguagePicker />
            <Link to="/login" className="btn-ghost hidden sm:inline-flex">{t.logIn}</Link>
            <Link to="/register" className="btn-primary whitespace-nowrap max-sm:px-4">{t.getStarted}</Link>
          </div>
        </nav>
      </header>

      <main id="content">
        {/* Hero: try the camera coach straight away, before signing up */}
        <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-20">
          {/* grid-cols-1 (minmax(0,1fr)): on phones the column is the screen width, so long words wrap */}
          <div className="stagger flex min-w-0 flex-col items-start gap-6">
            <p className="pill-ok">{t.heroEyebrow}</p>
            <h1 className="w-full break-words text-[2.6rem] font-semibold leading-[1.05] [hyphens:auto] sm:text-6xl lg:text-[4.25rem]">{t.heroTitle}</h1>
            <p className="max-w-[52ch] text-lg text-muted">{t.heroText}</p>
            <div className="flex flex-wrap gap-3">
              <Link to="/register?role=physio" className="btn-primary btn-lg">{t.ctaPhysio}</Link>
              <Link to="/register?role=patient" className="btn-secondary btn-lg">{t.ctaPatient}</Link>
            </div>
            <Link to="/demo" className="link inline-flex items-center gap-2 font-semibold">
              <FlaskConical aria-hidden className="h-5 w-5" /> {t.physioDemoCta}
            </Link>
          </div>
          <div className="relative min-w-0 animate-fade-in [animation-delay:200ms]">
            <div aria-hidden className="absolute -inset-x-3 -inset-y-6 -z-10 rounded-[3rem] sm:-inset-6 bg-gradient-to-br from-accent-tint via-white to-amber-tint" />
            <TryItYourself />
          </div>
        </section>

        {/* Facts from the business plan */}
        <section data-reveal className="mx-auto max-w-6xl px-4 sm:px-6">
          <dl className="grid gap-3 sm:grid-cols-4">
            {[
              ['8', t.statLangs],
              [t.statFreeValue, t.statFree],
              ['1,334', t.statPhysios],
              [<LockKeyhole key="l" aria-hidden className="h-8 w-8" />, t.statPrivate],
            ].map(([value, label], i) => (
              <div key={i} className="flex flex-col rounded-3xl bg-white px-5 py-4 shadow-soft">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="order-first text-3xl font-semibold text-accent">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Live demo: the physios' demo with sample patients */}
        <section id="demo" data-reveal className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-24 sm:px-6">
          <p className="pill-ok">{t.showEyebrow}</p>
          <h2 className="mt-4 max-w-2xl min-w-0 break-words text-3xl font-semibold [hyphens:auto] sm:text-5xl">{t.showTitle}</h2>
          <p className="mt-4 max-w-[60ch] text-lg text-muted">{t.showSub}</p>
          <div className="mt-10 max-w-2xl">
            <div className="flex flex-col items-start gap-4 rounded-[2rem] bg-white p-6 shadow-soft ring-1 ring-ink/5 sm:p-8">
              <span aria-hidden className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-tint text-amber-ink">
                <FlaskConical className="h-6 w-6" />
              </span>
              <h3 className="text-2xl font-semibold">{t.physioDemoTitle}</h3>
              <p className="text-muted">{t.physioDemoText}</p>
              <Link to="/demo" className="btn-primary btn-lg">
                {t.physioDemoCta} <ArrowRight aria-hidden className="h-5 w-5 rtl:-scale-x-100" />
              </Link>
            </div>
          </div>
        </section>

        <section id="features" data-reveal className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-24 sm:px-6">
          <h2 className="max-w-2xl min-w-0 break-words text-3xl font-semibold [hyphens:auto] sm:text-5xl">{t.featuresTitle}</h2>
          <p className="mt-3 max-w-xl text-lg text-muted">{t.featuresSub}</p>
          {/* Uneven grid: the tracking feature, the product's core, gets the wide tile */}
          <ul className="mt-10 grid gap-4 md:grid-cols-6">
            {t.features.map(([title, text], i) => {
              const Icon = FEATURE_ICONS[i]
              const wide = i === 3
              return (
                <li key={title} className={`card card-hover flex flex-col gap-3 p-6 ${wide ? 'bg-ink text-white md:col-span-4 md:row-span-2 md:p-9' : 'md:col-span-2'}`}>
                  <span className={`grid h-11 w-11 place-items-center rounded-2xl ${wide ? 'bg-white/10 text-amber' : 'bg-accent-tint text-accent'}`}>
                    <Icon aria-hidden className="h-5 w-5" />
                  </span>
                  <h3 className={`text-lg font-semibold ${wide ? 'text-2xl text-white sm:text-3xl' : ''}`}>{title}</h3>
                  <p className={wide ? 'max-w-md text-white/75' : 'text-sm text-muted'}>{text}</p>
                  {wide && (
                    <div className="mt-auto pt-6">
                      {/* Decorative: the tile's (translated) title and text already say what it shows */}
                      <img src="/feature-tracking.jpg" alt="" width="1146" height="1048" loading="lazy" decoding="async"
                        className="w-full rounded-2xl object-cover ring-1 ring-white/10" />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>

        <section id="how" data-reveal className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-24 sm:px-6">
          <h2 className="min-w-0 break-words text-3xl font-semibold [hyphens:auto] sm:text-5xl">{t.howTitle}</h2>
          {/* A real sequence, so the steps are numbered */}
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {t.howSteps.map(([title, text], i) => (
              <li key={title} className="relative overflow-hidden rounded-3xl bg-white p-7 shadow-soft">
                <span aria-hidden className="absolute -end-2 -top-6 text-[7rem] font-semibold leading-none text-accent-tint">{i + 1}</span>
                <h3 className="relative text-xl font-semibold">{title}</h3>
                <p className="relative mt-2 text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="pricing" data-reveal className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-24 sm:px-6">
          <h2 className="min-w-0 break-words text-3xl font-semibold [hyphens:auto] sm:text-5xl">{t.pricingTitle}</h2>
          <p className="mt-3 max-w-2xl text-lg text-muted">{t.pricingSub}</p>
          <div className="mt-10 grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
            <ul className="grid gap-4 sm:grid-cols-3">
              {Object.entries(PLANS).map(([key, p]) => (
                <li key={key} className={`card flex flex-col gap-2 p-6 ${key === 'growth' ? 'ring-2 ring-accent' : ''}`}>
                  {key === 'growth' && <span className="pill-ok absolute -top-3 start-5 text-xs shadow-soft">{t.popular}</span>}
                  <h3 className="text-lg font-semibold">{t.plans[key]}</h3>
                  <p className="text-4xl font-semibold tabular-nums">${p.price}<span className="text-base font-medium text-muted">{t.perMonth}</span></p>
                  <p className="text-sm text-muted">{t.upToPatients(p.maxPatients)}</p>
                  <p className="text-sm text-muted">{t.exercisesPerPatient(p.maxExercises)}</p>
                  <p className="text-sm font-semibold text-accent">{t.perPatient((p.price / p.maxPatients).toFixed(2))}</p>
                </li>
              ))}
              <li className="sm:col-span-3 rounded-3xl bg-amber-tint px-5 py-4 text-sm text-amber-ink">
                {t.annualNote}
              </li>
            </ul>
            <PriceCalculator />
          </div>
        </section>

        <section id="trust" data-reveal className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-24 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr]">
            <div>
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent text-white shadow-soft"><BadgeCheck aria-hidden className="h-7 w-7" /></span>
              <h2 className="mt-5 min-w-0 break-words text-3xl font-semibold [hyphens:auto] sm:text-5xl">{t.trustTitle}</h2>
              <p className="mt-3 text-lg text-muted">{t.trustSub}</p>
            </div>
            <ol className="relative flex flex-col gap-3 before:absolute before:inset-y-6 before:start-[1.45rem] before:w-0.5 before:rounded-full before:bg-accent/25">
              {t.trustSteps.map(([title, text], i) => (
                <li key={title} className="relative flex items-start gap-4 rounded-3xl bg-white p-4 shadow-soft">
                  <span className="z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-white">{i + 1}</span>
                  <span>
                    <span className="block font-semibold">{title}</span>
                    <span className="text-sm text-muted">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section data-reveal className="mx-auto max-w-6xl px-4 pt-24 sm:px-6">
          <div className="flex items-center gap-3">
            <HandHeart aria-hidden className="h-8 w-8 shrink-0 text-accent" />
            <h2 className="min-w-0 break-words text-3xl font-semibold [hyphens:auto] sm:text-4xl">{t.aidTitle}</h2>
          </div>
          <p className="mt-3 max-w-2xl text-lg text-muted">{t.aidSub}</p>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {Object.entries(t.trackTitles).map(([k, [title, text]]) => (
              <li key={k} className="rounded-3xl bg-white p-5 shadow-soft">
                <span className="text-sm font-semibold text-accent">{k}</span>
                <h3 className="mt-1 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section data-reveal className="mx-auto max-w-6xl px-4 pt-24 sm:px-6">
          <div className="grid items-center gap-8 overflow-hidden rounded-[2.5rem] bg-ink p-8 text-white sm:p-12 lg:grid-cols-[auto_1fr]">
            <ShieldCheck aria-hidden className="h-16 w-16 text-accent-soft" />
            <div>
              <h2 className="min-w-0 break-words text-3xl font-semibold [hyphens:auto] text-white">{t.privacyTitle}</h2>
              <p className="mt-3 max-w-2xl text-lg text-white/80">{t.privacyText}</p>
            </div>
          </div>
        </section>

        {/* Short, self-contained answers: also what search engines and AI assistants quote */}
        <section id="faq" data-reveal className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-24 sm:px-6">
          <h2 className="min-w-0 break-words text-3xl font-semibold [hyphens:auto] sm:text-5xl">{t.faqTitle}</h2>
          <div className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {faqOf(t).map(([question, answer]) => (
              <div key={question} className="min-w-0 border-t border-ink/10 pt-5">
                <h3 className="text-lg font-semibold">{question}</h3>
                <p className="mt-2 text-muted">{answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section data-reveal className="mx-auto max-w-3xl px-4 pt-24 text-center sm:px-6">
          <Globe2 aria-hidden className="mx-auto h-10 w-10 text-accent" />
          <h2 className="mt-4 min-w-0 break-words text-3xl font-semibold [hyphens:auto] sm:text-5xl">{t.finalTitle}</h2>
          <p className="mt-3 text-lg text-muted">{t.finalText}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/register?role=physio" className="btn-primary btn-lg">{t.ctaPhysio}</Link>
            <Link to="/register?role=patient" className="btn-secondary btn-lg">{t.ctaPatient}</Link>
          </div>
        </section>
      </main>
      {/* Real links to each language's own address, so crawlers find them */}
      <nav aria-label={t.language} className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-2 px-4 pt-20 text-sm sm:px-6">
        {APP_LANGS.map((l) => (
          <Link key={l.code} to={homePath(l.code)} replace hrefLang={hreflang(l.code)} lang={hreflang(l.code)} className="link font-medium" onClick={() => setLang(l.code)}>{l.label}</Link>
        ))}
      </nav>
      <SiteFooter />
    </>
  )
}
