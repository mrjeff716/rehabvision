// Exports RehabVision's facts straight from the backend code into
// data/facts.json, so the training data never quotes a stale number.
// Run from rehabvision-lm/:  node tools/export_facts.mjs
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const backend = path.join(here, '..', '..', 'backend', 'src')
const imp = (p) => import('file:///' + path.join(backend, p).replaceAll('\\', '/'))

const pricing = await imp('data/pricing.js')
const directory = await imp('data/directory.js')
const status = await imp('data/physioStatus.js')
const { CATALOG } = await imp('data/exercises.js')
const { MOVEMENTS } = await imp('data/movements.js')
const support = await imp('data/supportKnowledge.js')

const REGION_NAMES = {
  beirut: 'Beirut', keserwan_jbeil: 'Keserwan-Jbeil', mount_lebanon: 'Mount Lebanon (rest)', north_koura: 'North: Koura',
  bekaa: 'Bekaa', north_tripoli: 'North: Tripoli, Danniyeh', south: 'South', nabatieh: 'Nabatieh', baalbek_hermel: 'Baalbek-Hermel', akkar: 'Akkar',
}

const regions = Object.keys(pricing.REGIONS).map((r) => ({
  key: r,
  name: REGION_NAMES[r],
  discount: pricing.regionalDiscount(r),
  plans: Object.fromEntries(Object.keys(pricing.PLANS).map((p) => [p, {
    monthly: pricing.quote({ plan: p, region: r }).monthly,
    annual: pricing.quote({ plan: p, region: r, annual: true }).dueNow,
  }])),
  featuring: Object.fromEntries(directory.FEATURE_DAYS.map((d) => [d,
    directory.featuringQuote({ days: d, pricePerDay: directory.DEFAULT_SETTINGS.pricePerDay, region: r })])),
}))

const facts = {
  plans: pricing.PLANS,
  maxRegional: pricing.MAX_REGIONAL,
  maxTotal: pricing.MAX_TOTAL,
  minMonthly: pricing.MIN_MONTHLY,
  annualMonthsPaid: pricing.ANNUAL_MONTHS_PAID,
  trialDays: status.TRIAL_DAYS,
  payGraceDays: status.PAY_GRACE_DAYS,
  verifyGraceDays: status.GRACE_DAYS,
  featureDays: directory.FEATURE_DAYS,
  featurePricePerDay: directory.DEFAULT_SETTINGS.pricePerDay,
  regions,
  exercises: CATALOG.exercises,
  catalogNotes: { safety: CATALOG.safety_note, measurement: CATALOG.measurement_note, scope: CATALOG.scope_note },
  movements: MOVEMENTS,
  places: support.SUPPORT_PLACES,
  guides: {
    patient: support.supportSystemPrompt({ role: 'patient', name: '', lang: 'en' }),
    physio: support.supportSystemPrompt({ role: 'physio', name: '', lang: 'en' }),
  },
}

mkdirSync(path.join(here, '..', 'data'), { recursive: true })
writeFileSync(path.join(here, '..', 'data', 'facts.json'), JSON.stringify(facts, null, 1))
console.log(`facts.json: ${regions.length} regions, ${facts.exercises.length} exercises`)
