'use server'

import { cookies } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { validSalonSlug } from '@/lib/supabase/registration'
import { management } from '@/lib/supabase/management'
import { isPlainText } from '@/lib/inputValidation'
import { validatePhoneNumber } from '@/lib/phoneValidation'
import { hasActiveSubscription } from '@/lib/subscription'
import { isSupportedCountry } from 'libphonenumber-js/max'

export async function selectLocation(id: string) {
  const { salons } = await management()
  if (!salons.some(salon => salon.id === id)) throw new Error('Geen toegang tot deze locatie.')
  const store = await cookies()
  store.set('active-salon', id, { httpOnly: true, sameSite: 'lax', path: '/admin' })
}

export async function addLocation(form: FormData) {
  const name = String(form.get('name') ?? '').trim()
  const address = String(form.get('address') ?? '').trim()
  const slug = String(form.get('slug') ?? '').trim().toLowerCase()
  if (!name || !isPlainText(name, 100) || /[<>]/.test(name) ||
    !isPlainText(address, 180) || !validSalonSlug(slug) ||
    typeof form.get('name') !== 'string' || typeof form.get('address') !== 'string' || typeof form.get('slug') !== 'string') {
    return 'Controleer de naam, het adres en de boekingslink.'
  }
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return 'Log opnieuw in.'
  const { data: links, error: linkError } = await db.from('salon_managers')
    .select('salon_id').eq('user_id', user.id).eq('role', 'owner').limit(1)
  if (linkError) return 'Het account kon niet worden gecontroleerd.'
  const firstSalon = links.length === 0
  const country = String(form.get('country') ?? 'NL').trim().toUpperCase()
  const phone = String(form.get('phone') ?? '').trim()
  const companyNumber = String(form.get('companyNumber') ?? '').trim()
  if (!isSupportedCountry(country) || !isPlainText(companyNumber, 32) ||
      (country === 'NL' && companyNumber && !/^\d{8}$/.test(companyNumber))) {
    return 'Controleer het land en het registratienummer.'
  }
  const contact = phone ? validatePhoneNumber(country, phone) : null
  if (contact && !contact.valid) return contact.reason

  if (firstSalon) {
    const { data: billing, error } = await db.from('kapper_billing')
      .select('status').eq('owner_id', user.id).maybeSingle()
    if (error) return 'Je abonnement kon niet worden gecontroleerd. Probeer het opnieuw.'
    if (!hasActiveSubscription(billing?.status)) return 'Je hebt een actief abonnement nodig om je salon te koppelen.'
  }

  const params = { p_owner: user.id, p_name: name, p_slug: slug,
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
