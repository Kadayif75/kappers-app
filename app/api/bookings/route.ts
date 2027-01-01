import { readApiJson } from '@/lib/apiRequestPolicy'
import { randomBytes } from 'node:crypto'
import { agendaWeekRange, isAgendaWeek } from '@/app/admin/agenda/agendaDate'
import { canReceiveEmail, isContactEmail } from '@/lib/emailValidation'
import { isMoney, isName, isPlainText } from '@/lib/inputValidation'
import { limitBookingEmailRequest, limitPublicRequest } from '@/lib/publicRequestLimit'
import { notifyBooking } from '@/app/actions/emailActions'
import { readSchedule, validChoice } from '@/lib/bookingSchedule'
import { cancelBookingPath, cancellationHash, validReminderCancellationToken } from '@/lib/bookingCancellation'
import { bookingCopy } from '@/lib/bookingCopy'
import { requestLanguage } from '@/lib/language'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { bookingFields, readBookings } from '@/lib/supabase/reads'
import { managerFor } from '../employees/manager'
import { bookingCalendarPath } from '@/lib/calendar/links'

function failure(error: string, status = 400) {
  return Response.json({ error }, { status })
}

function validBookingId(value: unknown) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0
  return typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) &&
    (value.length < 19 || value <= '9223372036854775807')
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
  const body = await readApiJson(request)
  const manual = body?.manual === true
  const language = manual ? 'nl' : requestLanguage(request)
  const copy = bookingCopy[language]
  if (!validChoice(body, manual) || (manual ? typeof body.time !== 'string' || !/^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/.test(body.time) : typeof body.booking_time !== 'string')) {
    return failure(copy.invalidSelection)
  }
  if (manual) {
    const access = await managerFor(body.salon_id)
    if (access instanceof Response) return access
  }
  const customerName = typeof body.customer_name === 'string' ? body.customer_name.trim() : ''
  const email = typeof body.customer_email === 'string' ? body.customer_email.trim().toLowerCase() : ''
  const notes = typeof body.notes === 'string' ? body.notes.trim() : ''
  if (!isName(customerName) || ((!manual || email) && !isContactEmail(email)) ||
    (body.notes != null && !isPlainText(body.notes, 2000, true)) ||
    (body.customer_email != null && typeof body.customer_email !== 'string')) {
    return failure(copy.invalidContact)
  }
  if (!manual) {
    const limited = await limitPublicRequest(request, 'booking-confirm', 20, 600)
    if (limited) return limited
  }

  try {
    const schedule = await readSchedule(body, manual)
    const slot = schedule?.slots.find(slot => manual ? slot.time === body.time : slot.booking_time === body.booking_time)
    if (!schedule || !slot) {
      return failure(copy.slotTaken, 409)
    }
    if (email && !await canReceiveEmail(email)) {
      return failure(manual ? 'Dit e-mailadres kan geen bevestiging ontvangen.' : copy.invalidEmail)
    }
    if (!manual) {
      const emailLimited = await limitBookingEmailRequest(email)
      if (emailLimited) return emailLimited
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
      customer_locale: language,
      notes,
      status: 'confirmed',
      cancellation_hash: cancellationHash(token),
    }).select(bookingFields).single()

    // Postgres rejects competing requests even if they saw the same free slot.
    if (error?.code === '23P01' || error?.code === '23505') {
      return failure(copy.slotTaken, 409)
    }
    if (error) return failure(copy.bookingError, 503)

    const cancelPath = cancelBookingPath(data.id, token, language)
    const calendarPath = bookingCalendarPath(data.id, cancellationHash(token))
    const calendarTiming = {
      start: new Date(slot.booking_time).toISOString(),
      end: new Date(Date.parse(slot.booking_time) + schedule.totalDuration * 60_000).toISOString(),
    }
    // Keep freely entered public notes in the booking, away from an unverified inbox.
    const emailed = await notifyBooking(data, { event: 'new', cancelPath, calendarPath, includeNotes: manual })
    return Response.json({ success: true, booking: { ...(manual ? data : {}), id: String(data.id), cancelPath, calendarPath, calendarTiming, emailed } },
      { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return failure(copy.bookingError, 503)
  }
}

// A customer can cancel a single confirmed appointment using a private booking link.
export async function PATCH(request: Request) {
  const copy = bookingCopy[requestLanguage(request)]
  const body = await readApiJson(request)
  if (!validBookingId(body?.id) || typeof body?.token !== 'string' || !/^(?:reminder-)?[0-9a-f]{64}$/.test(body.token)) {
    return failure(copy.invalidCancel)
  }
  const limited = await limitPublicRequest(request, 'booking-cancel', 30, 600)
  if (limited) return limited
  try {
    const db = createAdminClient()
    const reminder = body.token.startsWith('reminder-')
    let lookup = db.from('bookings').select('salon_id,booking_time,cancellation_hash,customer_email')
      .eq('id', body.id).eq('status', 'confirmed')
    if (!reminder) lookup = lookup.eq('cancellation_hash', cancellationHash(body.token))
    const { data: booking, error } = await lookup.maybeSingle()
    if (error || !booking || (reminder && !validReminderCancellationToken(body.token, String(body.id), booking))) {
      return failure(copy.invalidCancel, 404)
    }
    const { data } = await db.from('salon_preferences').select('rules')
      .eq('salon_id', booking.salon_id).single().throwOnError()
    const notice = data.rules.cancel
    if (Date.parse(booking.booking_time) <= Date.now() + notice * 60_000) {
      return failure(copy.cancelExpired, 409)
    }
    let cancellation = db.from('bookings').update({ status: 'cancelled', cancellation_hash: null })
      .eq('id', body.id).eq('booking_time', booking.booking_time).eq('cancellation_hash', booking.cancellation_hash)
      .eq('status', 'confirmed')
    if (reminder) cancellation = cancellation.eq('customer_email', booking.customer_email)
    const result = await cancellation.select(bookingFields).single()
    if (result.error) return failure(copy.cancelChanged, 409)
    const emailed = await notifyBooking(result.data, { event: 'cancel' })
    return Response.json({ success: true, emailed })
  } catch {
    return failure(copy.cancelError, 503)
  }
}

export async function PUT(request: Request) {
  const body = await readApiJson(request)
  if (!validBookingId(body?.id)) return failure('Geen geldige boeking opgegeven.')
  const fields = ['booking_time', 'status', 'customer_name', 'customer_email', 'notes', 'total_price', 'total_duration', 'tip']
  const changes = Object.fromEntries(Object.entries(body).filter(([field]) => fields.includes(field)))
  if (!Object.keys(changes).length) return failure('Geen wijzigingen opgegeven.')

  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return failure('Log opnieuw in.', 401)
  const { data: before } = await db.from('bookings').select('salon_id,booking_time,status,customer_email')
    .eq('id', body.id).maybeSingle()
  if (!before || (body.salon_id && before.salon_id !== body.salon_id)) return failure('Afspraak niet gevonden.', 404)
  if (('customer_name' in changes && !isName(changes.customer_name)) ||
    ('notes' in changes && changes.notes !== null && !isPlainText(changes.notes, 2000, true)) ||
    ('status' in changes && !['confirmed', 'completed', 'cancelled', 'no_show'].includes(String(changes.status))) ||
    ('total_price' in changes && !isMoney(changes.total_price)) || ('tip' in changes && !isMoney(changes.tip)) ||
    ('total_duration' in changes && (typeof changes.total_duration !== 'number' || !Number.isInteger(changes.total_duration) ||
      changes.total_duration < 1 || changes.total_duration > 1440)) ||
    ('booking_time' in changes && (typeof changes.booking_time !== 'string' || changes.booking_time.length > 35 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/.test(changes.booking_time) || !Number.isFinite(Date.parse(changes.booking_time))))) {
    return failure('Controleer de afspraakgegevens.')
  }
  if ('customer_email' in changes && changes.customer_email !== null && changes.customer_email !== '') {
    if (typeof changes.customer_email !== 'string') return failure('Controleer het e-mailadres.')
    changes.customer_email = changes.customer_email.trim().toLowerCase()
    if (changes.customer_email !== before.customer_email && !await canReceiveEmail(changes.customer_email as string)) {
      return failure('Controleer het e-mailadres en het maildomein.')
    }
  }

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
  const body = await readApiJson(request)
  if (!validBookingId(body?.id)) return failure('Geen geldige boeking opgegeven.')
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return failure('Log opnieuw in.', 401)
  const { data, error } = await db.from('bookings').delete().eq('id', body.id).select(bookingFields).single()
  if (error) return failure('De afspraak kon niet worden verwijderd.', 403)
  const emailed = data.status === 'confirmed' && Date.parse(data.booking_time) > Date.now()
    ? await notifyBooking(data, { event: 'cancel' }) : undefined
  return Response.json({ success: true, emailed })
}
