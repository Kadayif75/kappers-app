export function hasActiveSubscription(status: string | null | undefined) {
  return status === 'active' || status === 'trialing'
}
