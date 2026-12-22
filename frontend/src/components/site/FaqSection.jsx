// FaqSection.jsx — questions for physiotherapists and for patients.
// `only`: 'physios' or 'patients' shows just that list.

import { useSite } from '../../i18n/site'

export default function FaqSection({ only }) {
  const s = useSite().faq
  const lists = [['physios', s.physios, s.physioItems], ['patients', s.patients, s.patientItems]].filter(([key]) => !only || key === only)
  return (
    <section id="faq" className="site-section">
      <div className="site-wrap">
        <h2 className="site-h2">{s.title}</h2>
        <div className={`mt-10 grid items-start gap-x-16 gap-y-10 ${only ? 'max-w-3xl' : 'lg:grid-cols-2'}`}>
          {lists.map(([key, title, items]) => (
            <div key={key}>
              {!only && <h3 className="pb-3 text-xl font-semibold">{title}</h3>}
              <div className="border-t border-ink/20">
                {items.map(([q, a]) => (
                  <details key={q} className="site-faq">
                    <summary>{q}</summary>
                    <p className="max-w-[60ch] pb-5 text-muted">{a}</p>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
