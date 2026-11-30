// =============================================================================
// PhysioCard.jsx — one physiotherapist in the patients' list (and in the
// physio's own preview): photo, name + title, verified badge, region/area,
// years of experience, languages, top specialties, rating, and a "Featured" ribbon on top.
// The whole card is one link to the profile page (/physios/PT-XXXXXX).
// =============================================================================

import { Link } from 'react-router'
import { BadgeCheck, Home, MapPin, Star, Video } from 'lucide-react'
import { Avatar, FeaturedBanner, RatingBadge } from './parts'
import { useLang } from '../../i18n/AppLanguage'

export default function PhysioCard({ p, preview = false }) {
  const { t } = useLang()
  const place = [t.regions[p.region], p.area].filter(Boolean).join(' · ')
  const Wrapper = preview ? 'div' : Link
  return (
    <Wrapper {...(preview ? {} : { to: `/physios/${p.publicId}` })}
      className={`card flex h-full flex-col gap-3 p-5 ${preview ? '' : 'card-hover focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-accent'} ${p.featured ? 'card-featured' : ''}`}>
      {p.featured && <FeaturedBanner region={p.region} className="-mx-5 -mt-5 mb-1" />}
      <div className="flex items-start gap-4">
        <span className="relative shrink-0">
          <Avatar name={p.name} photoKey={p.photoKey} className={p.featured ? 'avatar-featured' : ''} />
          {p.featured && <span className="avatar-star" aria-hidden><Star /></span>}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-center gap-x-1.5 text-lg font-semibold leading-snug text-ink">
            <span className="truncate">{p.name}</span>
            <BadgeCheck aria-label={t.verifiedBadge} className="h-4 w-4 shrink-0 text-accent" />
          </h3>
          {p.title && <p className="truncate text-sm text-muted" dir="auto">{p.title}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <RatingBadge rating={p.rating} />
          </div>
        </div>
      </div>
      {place && <p className="flex items-center gap-1.5 text-sm text-muted"><MapPin aria-hidden className="h-4 w-4 shrink-0" /><span dir="auto">{place}</span></p>}
      <p className="text-sm text-ink">
        {p.years != null && <span className="font-semibold">{t.yearsExp(p.years)}</span>}
        {p.languages.length > 0 && <span className="text-muted">{p.years != null ? ' · ' : ''}{p.languages.map((l) => t.langNames[l]).join(', ')}</span>}
      </p>
      {(p.specialties.length > 0 || p.homeVisits || p.online) && (
        <ul className="mt-auto flex flex-wrap gap-1.5">
          {p.specialties.filter((s) => s !== 'home_visits').slice(0, 3).map((s) => <li key={s} className="chip">{t.specialtyNames[s]}</li>)}
          {p.homeVisits && <li className="chip bg-accent-tint text-accent-hover"><Home aria-hidden className="h-3.5 w-3.5" /> {t.homeVisits}</li>}
          {p.online && <li className="chip bg-accent-tint text-accent-hover"><Video aria-hidden className="h-3.5 w-3.5" /> {t.onlineFollowUp}</li>}
        </ul>
      )}
    </Wrapper>
  )
}
