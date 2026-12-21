export function hasActiveSubscription(status: string | null | undefined) {
  return status === 'active' || status === 'trialing'
}

export type PlanPreference = 'single' | 'business'

export function readPlanPreference(value: unknown): PlanPreference | null {
  return value === 'single' || value === 'business' ? value : null
}
