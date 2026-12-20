import { createHash, randomBytes } from 'node:crypto'
import { agendaWeekRange, isAgendaWeek } from '@/app/admin/agenda/agendaDate'
import { isEmail } from '@/lib/mail'
import { notifyBooking } from '@/app/actions/emailActions'
import { readSchedule, validChoice } from '@/lib/bookingSchedule'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { bookingFields, readBookings } from '@/lib/supabase/reads'
import { managerFor } from '../employees/manager'

function failure(error: string, status = 400) {
  return Response.json({ error }, { status })
}

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const salonId = searchParams.get('salon_id')
  const employeeId = searchParams.get('employee_id')
  const week = searchParams.get('week')
  if (week !== null && !isAgendaWeek(week)) return failure('Kies een geldige agendaweek.')
  if (!salonId && !employeeId) return failure('Kies een salon of medewerker.')

  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return failure('Log opnieuw in.', 401)

  try {
    const bookings = await readBookings(db, { salonId, employeeId, range: week ? agendaWeekRange(week) : undefined })
    return Response.json({ success: true, bookings }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch {
    return failure('Boekingen konden niet worden geladen.', 503)
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const manual = body?.manual === true
  if (!validChoice(body, manual) || (manual ? typeof body.time !== 'string' || !/^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/.test(body.time) : typeof body.booking_time !== 'string')) {
    return failure('Kies een geldig tijdstip en behandeling.')
  }
  if (manual) {
    const access = await managerFor(body.salon_id)
    if (access instanceof Response) return access
  }
  const customerName = typeof body.customer_name === 'string' ? body.customer_name.trim() : ''
  const email = typeof body.customer_email === 'string' ? body.customer_email.trim() : ''
  const notes = typeof body.notes === 'string' ? body.notes.trim() : ''
  if (!customerName || customerName.length > 150 || ((!manual || email) && !isEmail(email)) || notes.length > 2000) return failure('Controleer je naam, e-mailadres en opmerkingen.')

  try {
    const schedule = await readSchedule(body, manual)
    const slot = schedule?.slots.find(slot => manual ? slot.time === body.time : slot.booking_time === body.booking_time)
    if (!schedule || !slot) {
      return failure('Dit tijdstip is niet meer beschikbaar. Kies een ander tijdstip.', 409)
    }

    const token = randomBytes(32).toString('hex')
    const db = createAdminClient()
    const { data, error } = await db.from('bookings').insert({
      salon_id: body.salon_id,
      employee_id: body.employee_id,
      service_ids: body.service_ids,
      service_names: schedule.serviceNames,
      total_price: schedule.totalPrice,
      total_duration: schedule.totalDuration,
      booking_time: slot.booking_time,
      customer_name: customerName,
      customer_email: email || null,
      notes,
      status: 'confirmed',
      cancellation_hash: tokenHash(token),
    }).select(bookingFields).single()

    // Postgres rejects competing requests even if they saw the same free slot.
    if (error?.code === '23P01' || error?.code === '23505') {
      return failure('Dit tijdstip is zojuist geboekt. Kies een ander tijdstip.', 409)
    }
    if (error) return failure('De boeking kon niet worden opgeslagen.', 503)

    const cancelPath = `/cancel-booking/${data.id}#${token}`
    const emailed = await notifyBooking(data, { event: 'new', cancelPath })
    return Response.json({ success: true, booking: { ...(manual ? data : {}), id: String(data.id), cancelPath, emailed } },
      { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return failure('De boeking kon niet worden verwerkt.', 503)
  }
}

// A customer can cancel a single confirmed appointment using the private link from checkout.
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null)
  if (typeof body?.id !== 'string' || typeof body?.token !== 'string' || !/^[0-9a-f]{64}$/.test(body.token)) {
    return failure('De annuleringslink is ongeldig.')
  }
  try {
    const db = createAdminClient()
    const hash = tokenHash(body.token)
    const { data: booking, error } = await db.from('bookings').select('salon_id,booking_time')
      .eq('id', body.id).eq('cancellation_hash', hash).eq('status', 'confirmed').maybeSingle()
    if (error || !booking) return failure('De afspraak is al geannuleerd of de link is ongeldig.', 404)
    const { data } = await db.from('salon_preferences').select('rules')
      .eq('salon_id', booking.salon_id).single().throwOnError()
    const notice = data.rules.cancel
    if (Date.parse(booking.booking_time) <= Date.now() + notice * 60_000) {
      return failure('De annuleringstermijn is verstreken. Neem contact op met de salon.', 409)
    }
    const result = await db.from('bookings').update({ status: 'cancelled', cancellation_hash: null })
      .eq('id', body.id).eq('booking_time', booking.booking_time).eq('cancellation_hash', hash)
      .eq('status', 'confirmed').select(bookingFields).single()
    if (result.error) return failure('De afspraak is al gewijzigd. Neem contact op met de salon.', 409)
    const emailed = await notifyBooking(result.data, { event: 'cancel' })
    return Response.json({ success: true, emailed })
  } catch {
    return failure('De afspraak kon niet worden geannuleerd.', 503)
  }
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null)
  if (!body?.id) return failure('Geen boeking opgegeven.')
  const fields = ['booking_time', 'status', 'customer_name', 'customer_email', 'notes', 'total_price', 'total_duration', 'tip']
  const changes = Object.fromEntries(Object.entries(body).filter(([field]) => fields.includes(field)))
  if (!Object.keys(changes).length) return failure('Geen wijzigingen opgegeven.')

  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return failure('Log opnieuw in.', 401)
  const { data: before } = await db.from('bookings').select('salon_id,booking_time,status,customer_email')
    .eq('id', body.id).maybeSingle()
  if (!before || (body.salon_id && before.salon_id !== body.salon_id)) return failure('Afspraak niet gevonden.', 404)
  if (changes.customer_email && !isEmail(changes.customer_email)) return failure('Controleer het e-mailadres.')

  // Only the request that applied this transition can trigger the notification.
  let query = db.from('bookings').update(changes).eq('id', body.id)
    .eq('salon_id', before.salon_id).eq('booking_time', before.booking_time)
  query = before.status === null ? query.is('status', null) : query.eq('status', before.status)
  const { data, error } = await query.select(bookingFields).maybeSingle()
  if (error?.code === '23P01') return failure('Dit tijdstip is al bezet.', 409)
  if (error) return failure('De afspraak kon niet worden gewijzigd.', 403)
  if (!data) return failure('De afspraak is al gewijzigd of niet toegankelijk.', 409)
  const previous = before.booking_time
  const cancelled = data.status === 'cancelled' && before.status !== 'cancelled'
  const moved = data.status === 'confirmed' && Date.parse(previous) !== Date.parse(data.booking_time)
  const emailed = cancelled || moved
    ? await notifyBooking({ ...data, customer_email: before.customer_email === data.customer_email ? data.customer_email : null },
      cancelled ? { event: 'cancel' } : { event: 'moved', previous })
    : undefined
  return Response.json({ success: true, booking: data, emailed })
}

export async function DELETE(request: Request) {
  const body = await request.json().catch(() => null)
  if (!body?.id) return failure('Geen boeking opgegeven.')
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return failure('Log opnieuw in.', 401)
  const { data, error } = await db.from('bookings').delete().eq('id', body.id).select(bookingFields).single()
  if (error) return failure('De afspraak kon niet worden verwijderd.', 403)
  const emailed = data.status === 'confirmed' && Date.parse(data.booking_time) > Date.now()
    ? await notifyBooking(data, { event: 'cancel' }) : undefined
  return Response.json({ success: true, emailed })
}
