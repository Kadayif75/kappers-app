'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { readFlexUsage } from '@/lib/supabase/subscription'
import { flexCapacity, flexQuote, readFlexNeeds } from '@/lib/subscription'
import { changeFlexCapacity, platformStripeConfig, startStripeCheckout } from '@/lib/stripeBilling'

export async function beginCheckout(barbers: unknown, locations: unknown, setup: boolean) {
  const config = platformStripeConfig()
  if (!config?.flex) return { error: 'Het betaalformulier is nog niet beschikbaar.' }
  const needs = readFlexNeeds(barbers, locations)
  if (!needs) return { error: 'Controleer het aantal medewerkers en vestigingen.' }
  const db = await createClient()
  const { data: { user }, error } = await db.auth.getUser()
  if (error || !user) return { error: 'Log opnieuw in om door te gaan naar Stripe.' }
  try {
    const usage = await readFlexUsage(user.id)
    const capacity = flexCapacity(flexQuote(needs))
    if (capacity.barbers < usage.barbers || capacity.locations < usage.locations) {
      return { error: 'Kies aantallen die passen bij je huidige gebruik.' }
    }
    return await startStripeCheckout(config, user, needs, setup === true)
  } catch {
    return { error: 'Het betaalformulier kon niet worden geopend. Probeer het opnieuw.' }
  }
}

export async function updateCapacity(barbers: unknown, locations: unknown, oldBarbers: unknown, oldLocations: unknown) {
  const config = platformStripeConfig()
  if (!config?.flex) return { error: 'Abonnementsbeheer is nog niet beschikbaar.' }
  const needs = readFlexNeeds(barbers, locations)
  const previous = readFlexNeeds(oldBarbers, oldLocations)
  if (!needs || !previous) return { error: 'Controleer het aantal medewerkers en vestigingen.' }
  const db = await createClient()
  const { data: { user }, error } = await db.auth.getUser()
  if (error || !user) return { error: 'Log opnieuw in om je abonnement aan te passen.' }
  try {
    const result = await changeFlexCapacity(config, user.id, needs, flexQuote(previous))
    revalidatePath('/admin', 'layout')
    return result
  } catch {
    return { error: 'De wijziging kon niet worden verwerkt. Controleer je betaalmethode en probeer het opnieuw.' }
  }
}
