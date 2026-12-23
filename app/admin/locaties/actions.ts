'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { validSalonSlug } from '@/lib/supabase/registration'
import { management } from '@/lib/supabase/management'
import { isCompanyRegistration, isSalonName, isStreetAddress, salonNameError } from '@/lib/inputValidation'
import { validatePhoneNumber } from '@/lib/phoneValidation'
import { isSupportedCountry } from 'libphonenumber-js/max'
import { hasActiveSubscription, readPlanNeeds, readPlanPreference } from '@/lib/subscription'
import { isId } from '@/app/api/employees/manager'

export async function selectLocation(id: string) {
  const { salons } = await management()
  if (!salons.some(salon => salon.id === id)) throw new Error('Geen toegang tot deze locatie.')
  const store = await cookies()
  store.set('active-salon', id, { httpOnly: true, sameSite: 'lax', path: '/admin' })
}

export async function renameLocation(id: string, form: FormData) {
  if (!isId(id)) return 'Ongeldige locatie.'
  const name = form.get('name')
  if (!isSalonName(name)) return salonNameError

  const db = await createClient()
  const { data: { user }, error: authError } = await db.auth.getUser()
  if (authError || !user) return 'Log opnieuw in.'
  const { data, error } = await db.from('salons')
    .update({ name: name.trim().normalize('NFC') }).eq('id', id).select('slug').maybeSingle()
  if (error?.code === '23514') return salonNameError
  if (error) return 'De salonnaam kon niet worden opgeslagen. Probeer het opnieuw.'
  if (!data) return 'Je kunt alleen de naam van je eigen salon wijzigen.'

  revalidatePath('/admin', 'layout')
  revalidatePath('/' + encodeURIComponent(data.slug))
  revalidatePath('/embed/' + encodeURIComponent(data.slug))
  return null
}

export async function addLocation(form: FormData) {
  const name = form.get('name')
  const address = String(form.get('address') ?? '').trim()
  const slug = String(form.get('slug') ?? '').trim().toLowerCase()
  if (!isSalonName(name)) return salonNameError
  if (typeof form.get('address') !== 'string' || !isStreetAddress(address)) return 'Vul een geldig adres in.'
  if (typeof form.get('slug') !== 'string' || !validSalonSlug(slug)) return 'Controleer de boekingslink.'
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return 'Log opnieuw in.'
  const { data: links, error: linkError } = await db.from('salon_managers')
    .select('salon_id').eq('user_id', user.id).eq('role', 'owner').limit(1)
  if (linkError) return 'Het account kon niet worden gecontroleerd.'
  const firstSalon = links.length === 0
  const { barbr_plan_preference, barbr_plan_barbers, barbr_plan_locations } = user.user_metadata
  const hasPlanChoice = readPlanPreference(barbr_plan_preference) && readPlanNeeds(barbr_plan_barbers, barbr_plan_locations)
  if (firstSalon && !hasPlanChoice) {
    const { data: billing, error } = await db.from('kapper_billing')
      .select('status').eq('owner_id', user.id).maybeSingle()
    if (error) return 'Je abonnement kon niet worden gecontroleerd. Probeer het opnieuw.'
    if (!hasActiveSubscription(billing?.status)) return 'Kies eerst een pakket voor je salon.'
  }
  const country = String(form.get('country') ?? 'NL').trim().toUpperCase()
  const phone = String(form.get('phone') ?? '').trim()
  const companyNumber = String(form.get('companyNumber') ?? '').trim()
  if (!isSupportedCountry(country) || !isCompanyRegistration(companyNumber, country)) {
    return 'Controleer het land en het registratienummer.'
  }
  const contact = phone ? validatePhoneNumber(country, phone) : null
  if (contact && !contact.valid) return contact.reason

  const params = { p_owner: user.id, p_name: name.trim().normalize('NFC'), p_slug: slug,
    p_phone: contact?.formatted ?? '', p_country: country, p_address: address }
  const admin = createAdminClient()
  const { data, error } = firstSalon
    ? await admin.rpc('register_salon', { ...params, p_kvk: companyNumber || null, p_invites: [] })
    : await admin.rpc('kapper_add_location', params)
  if (error?.code === '23505') return 'Deze boekingslink is al in gebruik.'
  if (error?.code === 'P0001') return error.message
  if (error || !data) return 'De locatie kon niet worden aangemaakt.'
  const store = await cookies()
  store.set('active-salon', data, { httpOnly: true, sameSite: 'lax', path: '/admin' })
  return null
}
