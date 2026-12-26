import 'server-only'
import { createAdminClient } from './admin'
import type { SubscriptionPlan } from '@/lib/subscription'

export async function readFlexUsage(ownerId: string) {
  const db = createAdminClient()
  const { data: usage } = await db.rpc('barbr_flex_usage', { p_owner: ownerId }).throwOnError()
  const data: unknown = usage
  if (!data || typeof data !== 'object' || !('barbers' in data) || !('locations' in data) ||
      typeof data.barbers !== 'number' || typeof data.locations !== 'number') {
    throw new Error('Gebruik kon niet worden gecontroleerd.')
  }
  return { barbers: data.barbers, locations: data.locations }
}

export async function readPlanOptions(ownerId: string) {
  const db = createAdminClient()
  const [catalog, usage] = await Promise.all([
    db.from('barbr_subscription_plans').select('id,name,max_barbers,max_locations')
      .order('sort_order').returns<SubscriptionPlan[]>().throwOnError(),
    db.rpc('barbr_plan_usage', { p_owner: ownerId }).throwOnError(),
  ])
  const data: unknown = usage.data
  if (!data || typeof data !== 'object' || !('barbers' in data) || !('locations' in data) ||
      typeof data.barbers !== 'number' || typeof data.locations !== 'number') {
    throw new Error('Het huidige team en de vestigingen konden niet worden geladen.')
  }
  return { plans: catalog.data, usage: { barbers: data.barbers, locations: data.locations } }
}
