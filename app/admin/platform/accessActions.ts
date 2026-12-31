'use server'

import { revalidatePath } from 'next/cache'
import { isPlainText } from '@/lib/inputValidation'
import { flexPricing, readFlexNeeds } from '@/lib/subscription'
import { accountAccess, isPlatformId, platformAdminContext } from './platformData'
import type { PlatformActionResult } from './activity'

export async function managePlatformAccess(accountId: string, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const operation = form.get('operation')
  if (!isPlatformId(accountId) || (operation !== 'grant' && operation !== 'revoke')) {
    return { error: 'Ongeldige actie voor tijdelijke toegang.' }
  }
  const revoke = operation === 'revoke'
  if (revoke && form.get('confirmed') !== 'on') return { error: 'Bevestig het intrekken van de gratis toegang.' }
  const { data, error } = await db.auth.admin.getUserById(accountId)
  if (error || !data.user) return { error: 'Het account kon niet worden gevonden.' }
  if (!revoke && accountAccess(data.user) !== 'Actief') return { error: 'Dit account moet eerst geactiveerd en gedeblokkeerd zijn.' }

  const days = Number(form.get('days'))
  const needs = readFlexNeeds(Number(form.get('barbers')), Number(form.get('locations')))
  const reason = form.get('reason')
  if (!revoke && (!Number.isInteger(days) || days < 1 || days > 730 || !needs ||
    needs.barbers < flexPricing.includedBarbers || needs.locations < flexPricing.includedLocations ||
    !isPlainText(reason, 200) || !reason.trim())) {
    return { error: 'Vul een reden, een looptijd van 1 tot 730 dagen en geldige limieten in.' }
  }
  const result = await db.rpc('barbr_platform_set_access_grant', {
    p_actor: actorId, p_owner: accountId, p_days: revoke ? null : days,
    p_barbers: revoke ? null : needs?.barbers, p_locations: revoke ? null : needs?.locations,
    p_reason: revoke ? null : reason,
  })
  if (result.error) {
    return { error: result.error.code === 'PZ001' ? result.error.message : 'De gratis toegang kon niet worden bijgewerkt.' }
  }
  revalidatePath('/admin', 'layout')
  return { message: revoke ? 'De gratis toegang is ingetrokken.' : 'De gratis toegang is opgeslagen.' }
}
