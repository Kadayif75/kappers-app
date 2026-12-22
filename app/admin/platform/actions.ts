'use server'

import { revalidatePath } from 'next/cache'
import { isName, isPlainText } from '@/lib/inputValidation'
import { isPlatformId, platformAdminContext } from './platformData'
import type { PlatformActionResult } from './activity'

export async function setPlatformBookingPause(salonId: string, paused: boolean) {
  const { db, actorId } = await platformAdminContext()
  if (!isPlatformId(salonId) || typeof paused !== 'boolean') return 'Ongeldige salon of boekingsstatus.'
  const { data: slug, error } = await db.rpc('barbr_platform_update_salon', {
    p_actor: actorId, p_salon: salonId, p_name: null, p_address: null, p_paused: paused,
  })
  if (error || typeof slug !== 'string') return 'De boekingsstatus kon niet worden gewijzigd.'
  refreshSalon(salonId, slug)
  return null
}

export async function updatePlatformSalon(salonId: string, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const name = form.get('name')
  const address = form.get('address')
  if (!isPlatformId(salonId) || !isName(name) || !isPlainText(address, 250)) return { error: 'Controleer de salonnaam en het adres.' }
  const { data: slug, error } = await db.rpc('barbr_platform_update_salon', {
    p_actor: actorId, p_salon: salonId, p_name: name.trim(), p_address: address.trim(), p_paused: null,
  })
  if (error || typeof slug !== 'string') return { error: 'De salongegevens konden niet worden opgeslagen.' }
  refreshSalon(salonId, slug)
  return { message: 'Salongegevens opgeslagen.' }
}

function refreshSalon(salonId: string, slug: string) {
  revalidatePath('/admin/platform')
  revalidatePath('/admin/platform/salons/' + salonId)
  revalidatePath('/admin/platform/logboek')
  revalidatePath('/' + encodeURIComponent(slug))
  revalidatePath('/embed/' + encodeURIComponent(slug))
}
