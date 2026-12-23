export function hasActiveSubscription(status: string | null | undefined) {
  return status === 'active' || status === 'trialing'
}

export type PlanPreference = 'basic' | 'starter' | 'professional' | 'business'

export function readPlanPreference(value: unknown): PlanPreference | null {
  return value === 'basic' || value === 'starter' || value === 'professional' || value === 'business' ? value : null
}

export type PlanNeeds = { barbers: number; locations: number }
export type SubscriptionPlan = {
  id: PlanPreference
  name: string
  max_barbers: number
  max_locations: number
}

export const corePlanFeatures = [
  'Online boekingspagina voor je salon',
  'Agenda voor online en handmatige afspraken',
  'Team en behandelingen beheren',
  'Klantenoverzicht en afspraakgeschiedenis',
  'Kasboek en inzichten in omzet en boekingen',
]

export const multiLocationFeature = 'Meerdere vestigingen beheren'

export function readPlanNeeds(barbers: unknown, locations: unknown): PlanNeeds | null {
  if (typeof barbers !== 'number' || typeof locations !== 'number' ||
      !Number.isSafeInteger(barbers) || !Number.isSafeInteger(locations) ||
      barbers < 1 || locations < 1) return null
  return { barbers, locations }
}

export function planFits(plan: SubscriptionPlan, needs: PlanNeeds) {
  return plan.max_barbers >= needs.barbers && plan.max_locations >= needs.locations
}
