// The home page's general questions, with the real prices filled in (texts: i18n/seo.js)
import { PLANS } from '../billing/pricing'
import { POLICY } from '../legal/business'

export const faqOf = (t) => [t.faq[0], [t.faqCostTitle, t.faqCost(PLANS, POLICY.trialDays)], ...t.faq.slice(1)]
