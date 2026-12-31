'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isSupportedCountry } from 'libphonenumber-js/max'
import { isCompanyRegistration, isSalonName, isStreetAddress, salonNameError } from '@/lib/inputValidation'
import { validatePhoneNumber } from '@/lib/phoneValidation'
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
  const country = String(form.get('country') ?? '').trim().toUpperCase()
  const phone = String(form.get('phone') ?? '').trim()
  const registration = String(form.get('registration') ?? '').trim()
  if (!isPlatformId(salonId)) return { error: 'Ongeldige salon.' }
  if (!isSalonName(name)) return { error: salonNameError }
  if (typeof address !== 'string' || !isStreetAddress(address.trim())) return { error: 'Vul een geldig adres in.' }
  if (!isSupportedCountry(country) || !isCompanyRegistration(registration, country)) {
    return { error: 'Controleer de landcode en het bedrijfsregistratienummer.' }
  }
  const contact = phone ? validatePhoneNumber(country, phone) : null
  if (contact && !contact.valid) return { error: contact.reason }
  const { data: slug, error } = await db.rpc('barbr_platform_update_salon_details', {
    p_actor: actorId, p_salon: salonId, p_name: name.trim().normalize('NFC'), p_address: address.trim(),
    p_phone: contact?.formatted ?? '', p_country: country, p_kvk: registration || null,
  })
  if (error || typeof slug !== 'string') return { error: 'De salongegevens konden niet worden opgeslagen.' }
  refreshSalon(salonId, slug)
  return { message: 'Salongegevens opgeslagen.' }
}

export async function deletePlatformSalon(salonId: string, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const name = form.get('confirmation')
  if (!isPlatformId(salonId) || typeof name !== 'string' || name.trim().length === 0 || name.length > 150) {
    return { error: 'Typ de salonnaam om het verwijderen te bevestigen.' }
  }
  const { data: slug, error } = await db.rpc('barbr_platform_delete_salon', {
    p_actor: actorId, p_salon: salonId, p_name: name.trim().normalize('NFC'),
  })
  if (error) return { error: 'De salon kon niet worden verwijderd.' }
  if (typeof slug !== 'string') return { error: 'De naam komt niet overeen of de salon is al verwijderd.' }
  refreshSalon(salonId, slug)
  revalidatePath('/admin', 'layout')
  redirect('/admin/platform?tab=salons&result=salon-deleted')
}

function refreshSalon(salonId: string, slug: string) {
  revalidatePath('/admin/platform')
  revalidatePath('/admin/platform/salons/' + salonId)
  revalidatePath('/admin/platform/logboek')
  revalidatePath('/' + encodeURIComponent(slug))
  revalidatePath('/embed/' + encodeURIComponent(slug))
  revalidatePath('/embed/id/' + salonId)
}
