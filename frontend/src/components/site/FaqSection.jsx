// FaqSection.jsx — general questions, then those of physiotherapists and of patients.
// `only`: 'physios' or 'patients' shows just that list.

import { useLang } from '../../i18n/AppLanguage'
import { useSite } from '../../i18n/site'
import { faqOf } from '../../seo/faq'

const Questions = ({ items }) => (
  <div className="border-t border-ink/20">
    {items.map(([q, a]) => (
      <details key={q} className="site-faq">
        <summary>{q}</summary>
        <p className="max-w-[60ch] pb-5 text-muted">{a}</p>
      </details>
    ))}
  </div>
)

export default function FaqSection({ only }) {
  const { t } = useLang()
  const s = useSite().faq
  const lists = [['physios', s.physios, s.physioItems], ['patients', s.patients, s.patientItems]].filter(([key]) => !only || key === only)
  return (
    <section id="faq" className="site-section">
      <div className="site-wrap">
        <h2 className="site-h2">{s.title}</h2>
        {!only && <div className="mt-10"><Questions items={faqOf(t)} /></div>}
        <div className={`mt-10 grid items-start gap-x-16 gap-y-10 ${only ? 'max-w-3xl' : 'lg:grid-cols-2'}`}>
          {lists.map(([key, title, items]) => (
            <div key={key}>
              {!only && <h3 className="pb-3 text-xl font-semibold">{title}</h3>}
              <Questions items={items} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
