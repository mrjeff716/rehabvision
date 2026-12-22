// StorySection.jsx — why the team built RehabVision, and the hackathon award.

import { useSite } from '../../i18n/site'

export default function StorySection() {
  const s = useSite().story
  return (
    <section id="about" className="site-section bg-white">
      <div className="site-wrap grid gap-x-20 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div>
          <h2 className="site-h2">{s.title}</h2>
          <p className="mt-8 border-s-4 border-amber ps-5">
            <span className="block text-2xl font-semibold">{s.award}</span>
            <span className="text-muted">{s.awardText}</span>
          </p>
        </div>
        <div className="flex max-w-[60ch] flex-col gap-5 text-lg">
          {s.paras.map((p, i) => <p key={i} className={i === 0 ? 'text-2xl font-medium leading-snug' : 'text-muted'}>{p}</p>)}
        </div>
      </div>
    </section>
  )
}
