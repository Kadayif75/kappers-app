'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isSupportedCountry } from 'libphonenumber-js/max'
import { offsetDays, salonDay } from '@/app/admin/agenda/agendaDate'
import { notifyBooking } from '@/app/actions/emailActions'
import { readSchedule, validChoice } from '@/lib/bookingSchedule'
import { embedOrigin } from '@/lib/embedPolicy'
import { isMoney, isName, isPlainText, isSalonName, isStreetAddress, salonNameError } from '@/lib/inputValidation'
import { validatePhoneNumber } from '@/lib/phoneValidation'
import { validSalonSlug } from '@/lib/supabase/registration'
import { bookingFields } from '@/lib/supabase/reads'
import { accountAccess, isPlatformId, platformAdminContext } from './platformData'
import type { PlatformActionResult } from './activity'

function refresh(salonId: string) {
  revalidatePath('/admin/platform')
  revalidatePath('/admin/platform/salons/' + salonId)
  revalidatePath('/admin/platform/salons/' + salonId + '/afspraken')
  revalidatePath('/admin/platform/logboek')
}

export async function savePlatformNote(kind: 'salon' | 'account', id: string, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const note = form.get('note')
  if (!isPlatformId(id) || !isPlainText(note, 2000, true) || !note.trim()) return { error: 'Schrijf een notitie van maximaal 2.000 tekens.' }
  const { error } = await db.rpc('barbr_platform_add_note', { p_actor: actorId, p_kind: kind, p_target: id, p_body: note })
  if (error) return { error: 'De notitie kon niet worden opgeslagen.' }
  revalidatePath('/admin/platform/' + (kind === 'salon' ? 'salons/' : 'accounts/') + id)
  revalidatePath('/admin/platform/logboek')
  return { message: 'Notitie opgeslagen.' }
}

export async function revokePlatformSessions(accountId: string, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  if (!isPlatformId(accountId) || form.get('confirmed') !== 'on') return { error: 'Bevestig dat je alle sessies wilt beëindigen.' }
  const { data: count, error } = await db.rpc('barbr_platform_revoke_sessions', { p_actor: actorId, p_account: accountId })
  if (error || typeof count !== 'number') return { error: 'De sessies konden niet worden beëindigd.' }
  revalidatePath('/admin/platform/accounts/' + accountId)
  revalidatePath('/admin/platform/logboek')
  return { message: count.toString() + ' sessies beëindigd. Bekende browsers zijn opnieuw te verifiëren.' }
}

export async function createPlatformSalon(accountId: string, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  if (!isPlatformId(accountId)) return { error: 'Dit account is niet geldig.' }
  const name = form.get('name')
  const address = form.get('address')
  const slug = String(form.get('slug') ?? '').trim().toLowerCase()
  const country = String(form.get('country') ?? '').trim().toUpperCase()
  const phone = String(form.get('phone') ?? '').trim()
  if (!isSalonName(name)) return { error: salonNameError }
  if (!isStreetAddress(address) || !validSalonSlug(slug) || !isSupportedCountry(country)) {
    return { error: 'Controleer het adres, de landcode en de boekingslink.' }
  }
  const contact = phone ? validatePhoneNumber(country, phone) : null
  if (contact && !contact.valid) return { error: contact.reason }
  const { data: account, error: accountError } = await db.auth.admin.getUserById(accountId)
  if (accountError || !account.user || accountAccess(account.user) !== 'Actief') return { error: 'De eigenaar heeft een actief, bevestigd account nodig.' }
  const { data, error } = await db.rpc('barbr_platform_create_salon', {
    p_actor: actorId, p_owner: accountId, p_name: name.trim().normalize('NFC'),
    p_address: address.trim(), p_slug: slug, p_country: country, p_phone: contact?.formatted ?? '',
  })
  if (error?.code === '23505') return { error: 'Deze boekingslink is al in gebruik.' }
  if (error?.code === 'P0001') return { error: error.message }
  if (error || !isPlatformId(data)) return { error: 'De vestiging kon niet worden aangemaakt.' }
  refresh(data)
  revalidatePath('/admin/platform/accounts/' + accountId)
  redirect('/admin/platform/salons/' + data)
}

const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function readOpeningHours(form: FormData) {
  const day = form.get('day')
  const starts = form.getAll('start')
  const ends = form.getAll('end')
  if (typeof day !== 'string' || !/^[0-6]$/.test(day) || starts.length !== ends.length || starts.length > 10) return null
  const open = form.get('open') === 'on'
  const slots: { start: string; end: string }[] = []
  for (const [index, start] of starts.entries()) {
    const end = ends[index]
    if (start === '' && end === '') continue
    if (typeof start !== 'string' || typeof end !== 'string' || !clockTime.test(start) || !clockTime.test(end) || start >= end) return null
    slots.push({ start, end })
  }
  slots.sort((a, b) => a.start.localeCompare(b.start))
  if ((open && !slots.length) || slots.some((slot, index) => index > 0 && slots[index - 1].end > slot.start)) return null
  return { day, hours: { open, slots } }
}

export async function managePlatformSalon(salonId: string, itemId: string | null, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const operation = form.get('operation')
  if (!isPlatformId(salonId) || (itemId !== null && !isPlatformId(itemId))) return { error: 'Ongeldige salon of selectie.' }
  let value: unknown = null
  switch (operation) {
    case 'archive':
    case 'restore':
      if (form.get('confirmed') !== 'on') return { error: 'Bevestig de wijziging.' }
      break
    case 'booking':
      value = form.get('enabled') === 'on'
      break
    case 'opening':
      value = readOpeningHours(form)
      if (!value) return { error: 'Vul geldige openingstijden in zonder overlap.' }
      break
    case 'employee_edit': {
      const name = form.get('name')
      const start = form.get('start')
      const end = form.get('end')
      const days = [...new Set(form.getAll('days'))]
      if (!isName(name, 100) || typeof start !== 'string' || typeof end !== 'string' || !clockTime.test(start) ||
        !clockTime.test(end) || start >= end || days.some(day => typeof day !== 'string' || !/^[0-6]$/.test(day))) {
        return { error: 'Controleer de naam, werkdagen en werktijden.' }
      }
      value = { name: name.trim(), start, end, days: days.map(Number), shown: form.get('enabled') === 'on' }
      break
    }
    case 'service_edit': {
      const name = form.get('name')
      const price = form.get('price')
      const duration = Number(form.get('duration'))
      const employees = [...new Set(form.getAll('employees'))]
      if (!isPlainText(name, 100) || !name.trim() || typeof price !== 'string' || !price.trim() || !isMoney(Number(price)) ||
        !Number.isInteger(duration) || duration < 1 || duration > 1440 ||
        employees.length > 100 || !employees.every(isPlatformId)) return { error: 'Controleer de naam, prijs, duur en medewerkers.' }
      value = { name: name.trim(), price: Number(price), duration, active: form.get('enabled') === 'on', employees }
      break
    }
    case 'widget': {
      const input = form.get('origins')
      if (form.get('allowAll') === 'on') {
        if (typeof input === 'string' && input.trim()) return { error: 'Kies alle websites of vul een lijst in.' }
        break
      }
      if (typeof input !== 'string' || input.length > 3000) return { error: 'Vul maximaal tien HTTPS-adressen in.' }
      const origins = input.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
        .map(line => embedOrigin(line, process.env.NODE_ENV === 'development'))
      if (origins.length > 10 || origins.includes(null)) return { error: 'Gebruik maximaal tien HTTPS-adressen zonder pad.' }
      value = [...new Set(origins)]
      break
    }
    default: return { error: 'Ongeldige beheeractie.' }
  }
  const { data, error } = await db.rpc('barbr_platform_salon_setting', {
    p_actor: actorId, p_salon: salonId, p_item: itemId, p_action: operation, p_value: value,
  })
  if (error?.code === 'PZ001') return { error: error.message }
  if (error || data !== true) return { error: 'De instelling kon niet worden opgeslagen of is al gewijzigd.' }
  refresh(salonId)
  return { message: 'Instelling opgeslagen.' }
}

export async function transferPlatformSalon(salonId: string, previous: string | null, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const accountId = form.get('accountId')
  if (!isPlatformId(salonId) || (previous !== null && !isPlatformId(previous)) || !isPlatformId(accountId) || accountId === previous ||
      form.get('confirmation') !== 'OVERDRAGEN') return { error: 'Vul het account-ID in en typ OVERDRAGEN.' }
  const { data, error } = await db.auth.admin.getUserById(accountId)
  if (error || !data.user || accountAccess(data.user) !== 'Actief') return { error: 'De nieuwe eigenaar heeft een actief, bevestigd account nodig.' }
  const transfer = await db.rpc('barbr_platform_transfer_salon', {
    p_actor: actorId, p_salon: salonId, p_previous: previous, p_owner: accountId,
  })
  if (transfer.error?.code === 'PZ001') return { error: transfer.error.message }
  if (transfer.error || transfer.data !== true) return { error: 'De huidige eigenaarkoppeling is gewijzigd of bevat meerdere eigenaren.' }
  refresh(salonId)
  if (previous) revalidatePath('/admin/platform/accounts/' + previous)
  revalidatePath('/admin/platform/accounts/' + accountId)
  return { message: 'De nieuwe eigenaar is gekoppeld.' }
}

export async function managePlatformBooking(salonId: string, bookingId: string, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const operation = form.get('operation')
  const reason = form.get('reason')
  if (!isPlatformId(salonId) || !/^[1-9]\d{0,18}$/.test(bookingId) || !isPlainText(reason, 200) || !reason.trim() ||
      form.get('confirmed') !== 'on' || (operation !== 'cancel' && operation !== 'move')) {
    return { error: 'Vul een reden in en bevestig de wijziging.' }
  }
  const { data: booking, error } = await db.from('bookings').select(bookingFields)
    .eq('salon_id', salonId).eq('id', bookingId).eq('status', 'confirmed').maybeSingle()
  if (error || !booking || Date.parse(booking.booking_time) <= Date.now()) return { error: 'Deze afspraak is niet meer aanpasbaar.' }
  let newTime = null
  if (operation === 'move') {
    const date = form.get('date')
    const time = form.get('time')
    if (typeof date !== 'string' || typeof time !== 'string' || !clockTime.test(time) ||
      !booking.employee_id || date > offsetDays(salonDay(new Date()), 365)) return { error: 'Kies een geldige datum en tijd.' }
    const choice = { salon_id: salonId, employee_id: booking.employee_id, service_ids: booking.service_ids, date }
    if (!validChoice(choice, true)) return { error: 'De afspraak vereist een medewerker en een geldige behandeling.' }
    try {
      const schedule = await readSchedule(choice, true, bookingId)
      if (schedule?.totalDuration === booking.total_duration) newTime = schedule?.slots.find(slot => slot.time === time)?.booking_time ?? null
    } catch { return { error: 'De beschikbaarheid kon niet worden gecontroleerd.' } }
    if (!newTime || Date.parse(newTime) === Date.parse(booking.booking_time)) return { error: 'Kies een ander vrij tijdstip binnen de werk- en openingstijden. De behandelduur moet gelijk blijven.' }
  }
  const changed = await db.rpc('barbr_platform_change_booking', {
    p_actor: actorId, p_salon: salonId, p_booking: bookingId, p_expected: booking.booking_time, p_new_time: newTime, p_reason: reason,
  })
  if (changed.error?.code === '23P01') return { error: 'Dit tijdstip is net geboekt. Kies een ander tijdstip.' }
  if (changed.error || changed.data !== true) return { error: 'De afspraak is intussen gewijzigd of kon niet worden opgeslagen.' }
  const emailed = await notifyBooking({ ...booking, booking_time: newTime ?? booking.booking_time },
    newTime ? { event: 'moved', previous: booking.booking_time } : { event: 'cancel' })
  refresh(salonId)
  return { message: (newTime ? 'Afspraak verplaatst.' : 'Afspraak geannuleerd.') +
    (emailed ? ' De klantmail is verzonden.' : ' De klantmail kon niet worden bevestigd.') }
}
