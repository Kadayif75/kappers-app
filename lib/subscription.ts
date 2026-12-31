export function hasActiveSubscription(status: string | null | undefined) {
  return status === 'active' || status === 'trialing'
}

export type AccessGrant = { expires_at: string; barbers: number; locations: number }
type SubscriptionAccess = { status: string | null; accessGrant?: AccessGrant | null } | null

export function activeAccessGrant(billing: SubscriptionAccess) {
  const grant = billing?.accessGrant
  return grant && Date.parse(grant.expires_at) > Date.now() ? grant : null
}

export function hasSubscriptionAccess(billing: SubscriptionAccess) {
  return hasActiveSubscription(billing?.status) || Boolean(activeAccessGrant(billing))
}

export type PlanPreference = 'basic' | 'starter' | 'professional' | 'business'

export function readPlanPreference(value: unknown): PlanPreference | null {
  return value === 'basic' || value === 'starter' || value === 'professional' || value === 'business' ? value : null
}

export type PlanNeeds = { barbers: number; locations: number }
export const flexPlan = 'flex'
export const flexPricing = {
  base: 500, barber: 100, location: 50, includedBarbers: 3, includedLocations: 2,
} as const
export const dutchVatPercent = 21

export function dutchVatCents(subtotalCents: number) {
  return Math.round(subtotalCents * dutchVatPercent / 100)
}

export type FlexExtras = { barbers: number; locations: number }

export function flexQuote(needs: PlanNeeds, baseTaxInclusive = true) {
  const barbers = Math.max(0, needs.barbers - flexPricing.includedBarbers)
  const locations = Math.max(0, needs.locations - flexPricing.includedLocations)
  const extrasSubtotal = barbers * flexPricing.barber + locations * flexPricing.location
  const baseSubtotal = baseTaxInclusive ? Math.round(flexPricing.base * 100 / (100 + dutchVatPercent)) : flexPricing.base
  const subtotal = baseSubtotal + extrasSubtotal
  const vat = baseTaxInclusive ? flexPricing.base - baseSubtotal + dutchVatCents(extrasSubtotal) : dutchVatCents(subtotal)
  return { barbers, locations, subtotal, vat, total: subtotal + vat }
}

export function flexCapacity(extras: FlexExtras) {
  return { barbers: flexPricing.includedBarbers + extras.barbers, locations: flexPricing.includedLocations + extras.locations }
}

export function readFlexNeeds(barbers: unknown, locations: unknown) {
  const needs = readPlanNeeds(barbers, locations)
  // Stripe quantities are stored as PostgreSQL integers in BARBR.
  return needs && needs.barbers <= 2_147_483_647 && needs.locations <= 2_147_483_647 ? needs : null
}
export type SubscriptionPlan = {
  id: PlanPreference
  name: string
  max_barbers: number
  max_locations: number
}

export const corePlanFeatures = [
  'Online boekingspagina voor je salon',
  'Boekingswidget voor je eigen website',
  'Agenda voor online en handmatige afspraken',
  'Team en behandelingen beheren',
  'Klantenoverzicht en afspraakgeschiedenis',
  'Kasboek en inzichten in omzet en boekingen',
]

const planOrder: PlanPreference[] = ['basic', 'starter', 'professional', 'business']

export const planDetails = {
  basic: {
    description: 'Plan en beheer afspraken voor je eigen stoel.',
    inherits: null,
    extras: [],
  },
  starter: {
    description: 'Maak boeken makkelijker voor klanten in je salon.',
    inherits: 'Basic',
    extras: ['Downloadbare QR-code voor je boekingspagina'],
  },
  professional: {
    description: 'Volg de prestaties van je team per barber.',
    inherits: 'Starter',
    extras: ['Exporteer omzet en boekingen per barber naar CSV'],
  },
  business: {
    description: 'Stuur meerdere salons aan vanuit één account.',
    inherits: 'Professional',
    extras: ['Meerdere vestigingen met eigen agenda en inzichten', 'Vergelijk omzet en boekingen per vestiging in één CSV'],
  },
} as const

export function includedPlanFeatures(plan: PlanPreference | typeof flexPlan) {
  const tiers = plan === flexPlan ? planOrder : planOrder.slice(0, planOrder.indexOf(plan) + 1)
  const extras = tiers.flatMap(tier => [...planDetails[tier].extras])
  return [...corePlanFeatures, ...extras]
}

export function hasPlanAccess(billing: (NonNullable<SubscriptionAccess> & { plan: string | null }) | null, minimum: PlanPreference) {
  if (!hasActiveSubscription(billing?.status)) return Boolean(activeAccessGrant(billing))
  if (billing?.plan === flexPlan) return hasActiveSubscription(billing.status)
  const plan = readPlanPreference(billing?.plan?.toLowerCase())
  return plan !== null && hasActiveSubscription(billing?.status) && planOrder.indexOf(plan) >= planOrder.indexOf(minimum)
}

export function readPlanNeeds(barbers: unknown, locations: unknown): PlanNeeds | null {
  if (typeof barbers !== 'number' || typeof locations !== 'number' ||
      !Number.isSafeInteger(barbers) || !Number.isSafeInteger(locations) ||
      barbers < 1 || locations < 1) return null
  return { barbers, locations }
}
