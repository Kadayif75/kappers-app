'use server'

import { createClient } from '@/lib/supabase/server'
import { readPlanOptions } from '@/lib/supabase/subscription'
import { planFits, readPlanNeeds, readPlanPreference } from '@/lib/subscription'
import { startStripeTestCheckout, stripeTestConfig } from '@/lib/stripeTest'

export async function savePlanPreference(value: unknown, barbers: unknown, locations: unknown) {
  const id = readPlanPreference(value)
  const needs = readPlanNeeds(barbers, locations)
  if (!id || !needs) return 'Controleer je teamgrootte, vestigingen en pakketkeuze.'
  const db = await createClient()
  const { data: { user }, error } = await db.auth.getUser()
  if (error || !user) return 'Log opnieuw in om je voorkeur op te slaan.'

  const { plans, usage } = await readPlanOptions(user.id)
  const plan = plans.find(plan => plan.id === id)
  const required = { barbers: Math.max(needs.barbers, usage.barbers), locations: Math.max(needs.locations, usage.locations) }
  if (!plan || !planFits(plan, required)) return 'Dit pakket past niet bij je team en vestigingen.'
  const result = await db.auth.updateUser({ data: {
    barbr_plan_preference: id,
    barbr_plan_barbers: required.barbers,
    barbr_plan_locations: required.locations,
  } })
  return result.error ? 'Je voorkeur kon niet worden opgeslagen. Probeer het opnieuw.' : null
}

export async function beginTestCheckout(value: unknown, barbers: unknown, locations: unknown, cycle: unknown, setup: boolean) {
  const config = stripeTestConfig()
  if (!config) return { error: 'Stripe Checkout is nog niet ingericht voor deze lokale testomgeving.' }
  const planId = readPlanPreference(value)
  const needs = readPlanNeeds(barbers, locations)
  if (!planId || !needs || (cycle !== 'month' && cycle !== 'year')) {
    return { error: 'Controleer je pakketkeuze en betaalperiode.' }
  }
  const db = await createClient()
  const { data: { user }, error } = await db.auth.getUser()
  if (error || !user) return { error: 'Log opnieuw in om door te gaan naar Stripe.' }
  try {
    const { plans, usage } = await readPlanOptions(user.id)
    const plan = plans.find(plan => plan.id === planId)
    if (!plan || !planFits(plan, needs) || !planFits(plan, usage)) return { error: 'Dit pakket past niet bij je team en vestigingen.' }
    return await startStripeTestCheckout(config, user, planId, cycle, setup === true)
  } catch {
    return { error: 'De Stripe-testbetaling kon niet worden geopend. Controleer de sandbox-instellingen en probeer opnieuw.' }
  }
}
