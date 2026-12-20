import { randomInt } from 'node:crypto'
import { canReceiveEmail, mailConfig, sendMail } from '@/lib/mail'
import { otpStore } from '@/lib/otpStore'
import { readSchedule, validChoice } from '@/lib/bookingSchedule'
import { limitEmailRequest, limitPublicRequest } from '@/lib/publicRequestLimit'

export async function POST(request: Request) {
  if (!mailConfig()) return Response.json({ error: 'E-mailverzending is niet ingesteld.' }, { status: 503 })

  const body = await request.json().catch(() => null)
  const booking = body?.booking
  if (booking !== undefined && (!validChoice(booking) || typeof booking.booking_time !== 'string')) {
    return Response.json({ error: 'Kies een geldig tijdstip en behandeling.' }, { status: 400 })
  }
  const limit = await limitPublicRequest(request, 'send-code', 10, 600)
  if (limit) return limit
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!await canReceiveEmail(email)) {
    return Response.json({ error: 'Controleer je e-mailadres en het maildomein.' }, { status: 400 })
  }

  const code = randomInt(100000, 1000000).toString()
  try {
    if (booking) {
      const schedule = await readSchedule(booking)
      if (!schedule?.slots.some(slot => slot.booking_time === booking.booking_time)) {
        return Response.json({ error: 'Dit tijdstip is niet meer beschikbaar.' }, { status: 409 })
      }
    }
    const emailLimit = await limitEmailRequest(email)
    if (emailLimit) return emailLimit
    if (!await otpStore.set(email, code, booking?.salon_id)) {
      return Response.json({ error: 'Wacht één minuut voordat je een nieuwe code aanvraagt.' }, { status: 429 })
    }
    const sent = await sendMail({
      to: email, subject: booking ? 'Verificatiecode voor je afspraak' : 'Verificatiecode voor je salon', title: 'Bevestig je e-mailadres',
      description: booking ? 'Vul deze code in op de boekingspagina om je afspraak te bevestigen.'
        : 'Vul deze code in om de registratie van je salon af te ronden.',
      details: [['Verificatiecode', code]],
      footnote: 'Je code is 10 minuten geldig. Heb je deze code niet aangevraagd? Dan kun je deze e-mail negeren.',
    })
    if (sent) return Response.json({ success: true })
  } catch {
    return Response.json({ error: 'Verificatie is tijdelijk niet beschikbaar.' }, { status: 503 })
  }
  return Response.json({ error: 'De code kon niet worden verstuurd. Probeer het over een minuut opnieuw.' }, { status: 502 })
}
