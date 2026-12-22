// =============================================================================
// facts.js — what machines read about RehabVision: the structured data in every
// public page (schema.org) and /llms.txt, a plain summary for AI assistants.
// Both are made at build time from the app's own prices, exercises and texts,
// so they can't drift from what the site says.
// =============================================================================

import { ANNUAL_MONTHS_PAID, PLANS } from '../billing/pricing'
import { BUSINESS, POLICY } from '../legal/business'
import { APP_LANGS } from '../i18n/AppLanguage'
import { getStrings } from '../i18n/messages'
import { uiStrings } from '../i18n/ui'
import { homePath, POLICY_PAGES, SITE } from './paths'

const en = uiStrings('en')
export const DESCRIPTION = en.faq[0][1]
// Western Armenian has no 2-letter code of its own; search engines know "hy"
export const hreflang = (code) => (code === 'hyw' ? 'hy' : code)

export const faqOf = (t) => [t.faq[0], [t.faqCostTitle, t.faqCost(PLANS, POLICY.trialDays)], ...t.faq.slice(1)]

export function structuredData() {
  const org = { '@id': `${SITE}/#org` }
  const audience = (audienceType) => ({ '@type': 'Audience', audienceType })
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization', ...org, name: BUSINESS.name, url: `${SITE}/`,
        logo: `${SITE}/logo-mark.png`, description: DESCRIPTION, email: BUSINESS.email,
        address: { '@type': 'PostalAddress', addressCountry: 'LB' },
        areaServed: { '@type': 'Country', name: BUSINESS.country },
      },
      { '@type': 'WebSite', '@id': `${SITE}/#website`, name: BUSINESS.name, alternateName: ['Rehab Vision', 'rehabvision.org'], url: `${SITE}/`, publisher: org },
      {
        '@type': 'WebApplication', '@id': `${SITE}/#app`, name: BUSINESS.name, url: `${SITE}/`,
        description: DESCRIPTION, image: `${SITE}/feature-tracking.jpg`,
        applicationCategory: 'HealthApplication', operatingSystem: 'Any (web browser)',
        browserRequirements: 'Requires JavaScript and a camera',
        inLanguage: APP_LANGS.map((l) => hreflang(l.code)),
        featureList: en.features.map(([title, text]) => `${title}: ${text}`),
        audience: [audience('Physiotherapists'), audience('Physiotherapy patients')],
        offers: [
          { '@type': 'Offer', name: 'Patients', price: '0', priceCurrency: 'USD', description: 'Free for patients' },
          ...Object.entries(PLANS).map(([key, p]) => ({
            '@type': 'Offer', name: `${en.plans[key]} (physiotherapists)`, price: String(p.price), priceCurrency: 'USD', url: `${SITE}/pricing`,
            description: `Per month, ${en.upToPatients(p.maxPatients)}, ${en.exercisesPerPatient(p.maxExercises)}`,
          })),
        ],
        publisher: org,
      },
    ],
  }
}

export function llmsTxt() {
  const exercises = Object.values(getStrings('en').exercises)
  return `# RehabVision

> ${DESCRIPTION}

## Questions and answers

${faqOf(en).map(([q, a]) => `### ${q}\n\n${a}`).join('\n\n')}

## Plans for physiotherapists

${Object.entries(PLANS).map(([key, p]) => `- ${en.plans[key]}: $${p.price} per month, ${en.upToPatients(p.maxPatients)}, ${en.exercisesPerPatient(p.maxExercises)}`).join('\n')}
- Paying a year ahead: 12 months for the price of ${ANNUAL_MONTHS_PAID}

## Built-in exercises

${exercises.map((name) => `- ${name}`).join('\n')}

Physiotherapists can also create their own exercises.

## Pages

${APP_LANGS.map((l) => `- [Home (${en.langNames[hreflang(l.code)]})](${SITE}${homePath(l.code)})`).join('\n')}
${Object.entries(POLICY_PAGES).map(([path, [title, text]]) => `- [${title.split(' · ')[0]}](${SITE}${path}): ${text}`).join('\n')}

## Contact

${BUSINESS.email}
`
}
