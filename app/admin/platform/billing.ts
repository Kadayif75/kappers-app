export type PlatformBilling = {
  owner_id: string
  plan: string | null
  cycle: string | null
  status: string | null
  cancel_at_period_end: boolean
  trial_ends_at: string | null
  linked: boolean
}

export const statusLabels = {
  active: 'Actief',
  trialing: 'Proefperiode',
  past_due: 'Betaling achterstallig',
  unpaid: 'Onbetaald',
  canceled: 'Opgezegd',
  incomplete: 'Betaling in behandeling',
  incomplete_expired: 'Aanvraag verlopen',
  paused: 'Gepauzeerd',
} as const

export function billingStatus(billing?: Pick<PlatformBilling, 'status' | 'linked'> | null) {
  if (!billing) return 'Geen abonnement'
  if (!billing.status) return billing.linked ? 'Status onbekend' : 'Facturatie voorbereid'
  return Object.hasOwn(statusLabels, billing.status)
    ? statusLabels[billing.status as keyof typeof statusLabels] : billing.status
}

export function billingCycle(cycle?: string | null) {
  return cycle === 'month' ? 'Maandelijks' : cycle === 'year' ? 'Jaarlijks' : '—'
}

export function billingPlan(plan: string | null | undefined, names: ReadonlyMap<string, string>) {
  if (plan === 'flex') return 'BARBR'
  return plan ? names.get(plan.toLowerCase()) ?? plan : '—'
}

const localDate = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeZone: 'Europe/Amsterdam' })
const localDateTime = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Amsterdam' })

export function platformDate(value?: string | null) {
  const timestamp = value ? Date.parse(value) : NaN
  return Number.isFinite(timestamp) ? localDate.format(timestamp) : '—'
}

export function platformDateTime(value?: string | null) {
  const timestamp = value ? Date.parse(value) : NaN
  return Number.isFinite(timestamp) ? localDateTime.format(timestamp) : '—'
}
