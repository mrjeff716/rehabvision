// =============================================================================
// TryPage.jsx — /try: the public demo, open to everyone. Two ways in: the
// visitor's own camera, or a sample session without one (/try?mode=sample, so
// it can be linked to). The camera never starts from a link, only from the
// button on this page.
// =============================================================================

import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Camera, LoaderCircle, Play, ShieldCheck, X } from 'lucide-react'
import DemoSummary from '../components/site/DemoSummary'
import SampleSession from '../components/site/SampleSession'
import SiteLayout from '../components/site/SiteLayout'
import { useLang } from '../i18n/AppLanguage'
import { useSite } from '../i18n/site'

const LiveDemo = lazy(() => import('../components/site/LiveDemo')) // brings MediaPipe

export default function TryPage() {
  const { t } = useLang()
  const s = useSite().demo
  const [params, setParams] = useSearchParams()
  const [live, setLive] = useState(false)
  const [result, setResult] = useState(null)
  const top = useRef(null)
  const sample = params.get('mode') === 'sample'
  const view = sample ? 'sample' : live ? 'live' : result ? 'result' : 'choose'

  // Moving between views: keyboard and screen reader users follow along
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    top.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [view])

  const startLive = () => { setResult(null); setLive(true) }
  const startSample = () => { setLive(false); setResult(null); setParams({ mode: 'sample' }) }
  const exit = () => { setLive(false); setResult(null); if (sample) setParams({}, { replace: true }) }

  return (
    <SiteLayout>
      <main id="content" className="site-wrap w-full pb-16 pt-8 lg:pt-12">
        <div className="flex items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 ref={view === 'result' ? null : top} tabIndex={-1} className={`outline-none ${view === 'choose' ? 'site-h1' : 'text-2xl font-semibold sm:text-3xl'}`}>{s.title}</h1>
            {view === 'choose' && <p className="site-lead mt-4">{s.text}</p>}
          </div>
          {view !== 'choose' && <button type="button" className="btn-secondary shrink-0 whitespace-normal" onClick={exit}><X aria-hidden /> {s.exit}</button>}
        </div>

        <div className="mt-6 lg:mt-8">
          {view === 'choose' && (
            <div className="grid overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-ink/10 lg:grid-cols-[1.35fr_1fr]">
              <section className="flex flex-col items-start p-6 sm:p-10">
                <h2 className="text-3xl font-semibold">{s.camera}</h2>
                <p className="mt-3 text-lg text-muted">{s.cameraText}</p>
                <ul className="mt-5 flex flex-col gap-2.5">
                  {s.cameraPoints.map((x) => <li key={x} className="flex items-start gap-3"><ShieldCheck aria-hidden className="mt-1 h-5 w-5 shrink-0 text-accent" />{x}</li>)}
                </ul>
                <button type="button" className="btn-primary btn-lg mt-8 whitespace-normal max-sm:w-full" onClick={startLive}><Camera aria-hidden /> {s.cameraOn}</button>
                <p className="mt-3 max-w-[50ch] text-sm text-muted">{s.cameraNext}</p>
              </section>
              <section className="flex flex-col items-start border-t border-rule bg-paper p-6 sm:p-10 lg:border-s lg:border-t-0">
                <h2 className="text-2xl font-semibold">{s.sample}</h2>
                <p className="mt-3 text-muted">{s.sampleText}</p>
                <button type="button" className="btn-secondary btn-lg mt-8 whitespace-normal max-sm:w-full" onClick={startSample}><Play aria-hidden /> {s.sampleStart}</button>
              </section>
            </div>
          )}
          {view === 'live' && (
            <div className="overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-ink/10">
              <Suspense fallback={<p role="status" className="grid min-h-[20rem] place-items-center"><span className="flex items-center gap-3 font-semibold"><LoaderCircle aria-hidden className="h-6 w-6 animate-spin text-accent" /> {t.loading}</span></p>}>
                <LiveDemo onDone={(r) => { setLive(false); setResult(r) }} onSample={startSample} />
              </Suspense>
            </div>
          )}
          {view === 'sample' && <SampleSession />}
          {view === 'result' && <DemoSummary result={result} onAgain={startLive} headingRef={top} />}
        </div>
        <p className="mt-6 max-w-[75ch] text-sm text-muted">{s.note}</p>
      </main>
    </SiteLayout>
  )
}
