import { timingSafeEqual } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'
import { reminderCancellationToken } from '@/lib/bookingCancellation'
import { isEmail, mailConfig, sendMail } from '@/lib/mail'
import { createAdminClient } from '@/lib/supabase/admin'

export const maxDuration = 60

const date = new Intl.DateTimeFormat('nl-NL', {
  timeZone: 'Europe/Amsterdam', dateStyle: 'full', timeStyle: 'short',
})

type Claim = { booking_id: string; booking_time: string; lease_id: string }

function isAuthorized(request: Request) {
  const secret = process.env.APPOINTMENT_REMINDER_CRON_SECRET?.trim()
  const authorization = request.headers.get('authorization')
  if (!secret || secret.length < 32 || !authorization) return false
  const expected = Buffer.from('Bearer ' + secret)
  const actual = Buffer.from(authorization)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) return new Response(null, { status: 401 })
  if (!mailConfig()) return Response.json({ error: 'E-mailverzending is niet ingesteld.' }, { status: 503 })

  const stats = { sent: 0, skipped: 0, failed: 0, deferred: 0 }
  const timeout = AbortSignal.timeout(48_000)
  const stopStartingAt = Date.now() + 38_000
  try {
    const db = createAdminClient()
    const { data: claims } = await db.rpc('barbr_claim_appointment_reminders').abortSignal(timeout).throwOnError()
    if (!Array.isArray(claims)) throw new Error('Ongeldig antwoord van de herinneringstaak.')
    for (const claim of claims as Claim[]) {
      if (Date.now() >= stopStartingAt) {
        stats.deferred++
        continue
      }
      try {
        // Check the current booking and the salon preference again after claiming.
        const { data: booking } = await db.from('due_appointment_reminders')
          .select('booking_time,customer_name,customer_email,service_names,cancellation_hash,salon_name,address,cancellation_minutes')
          .eq('booking_id', claim.booking_id).eq('booking_time', claim.booking_time)
          .abortSignal(timeout).maybeSingle().throwOnError()
        if (!booking || !isEmail(booking.customer_email)) {
          stats.skipped++
          continue
        }

        const appointment = new Date(booking.booking_time)
        const details: [string, string][] = [['Datum en tijd', date.format(appointment)]]
        if (booking.service_names) details.push(['Behandeling', booking.service_names])
        if (booking.address) details.push(['Adres', booking.address])

        const canCancel = appointment.getTime() > Date.now() + (booking.cancellation_minutes ?? 1440) * 60_000
        const token = canCancel ? reminderCancellationToken(claim.booking_id, booking) : null
        const sent = await sendMail({
          to: booking.customer_email, subject: `Herinnering voor je afspraak bij ${booking.salon_name}`,
          title: 'Je afspraak komt eraan', greeting: `Hallo ${booking.customer_name},`,
          description: `Je hebt binnenkort een afspraak bij ${booking.salon_name}.`, details,
          action: token ? {
            label: 'Afspraak annuleren', path: `/cancel-booking/${claim.booking_id}#${token}`, secondary: true,
          } : undefined,
          footnote: token ? undefined : 'Kun je niet komen? Neem contact op met de salon.',
        }, `appointment-reminder/${claim.booking_id}/${appointment.toISOString()}`)
        if (sent) {
          await db.from('appointment_reminder_deliveries').update({ sent_at: new Date().toISOString() })
            .eq('booking_id', claim.booking_id).eq('booking_time', claim.booking_time).eq('lease_id', claim.lease_id)
            .abortSignal(timeout).throwOnError()
          stats.sent++
        } else {
          stats.failed++
        }
        await setTimeout(250)
      } catch {
        stats.failed++
      }
    }
    if (stats.failed) console.error('BARBR afspraakherinneringen: verzending of registratie mislukt.', stats.failed)
    return Response.json(stats, { headers: { 'Cache-Control': 'no-store' }, status: stats.failed ? 503 : 200 })
  } catch {
    console.error('BARBR afspraakherinneringen: ophalen mislukt.')
    return Response.json({ error: 'Afspraakherinneringen ophalen mislukt.' }, { status: 503 })
  }
}
