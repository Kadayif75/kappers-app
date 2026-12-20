import { randomInt } from 'node:crypto'
import { canReceiveEmail, mailConfig, sendMail } from '@/lib/mail'
import { otpStore } from '@/lib/otpStore'

export async function POST(request: Request) {
  if (!mailConfig()) return Response.json({ error: 'E-mailverzending is niet ingesteld.' }, { status: 503 })

  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!await canReceiveEmail(email)) {
    return Response.json({ error: 'Controleer je e-mailadres en het maildomein.' }, { status: 400 })
  }

  const code = randomInt(100000, 1000000).toString()
  try {
    if (!await otpStore.set(email, code)) {
      return Response.json({ error: 'Wacht één minuut voordat je een nieuwe code aanvraagt.' }, { status: 429 })
    }
    const sent = await sendMail({
      to: email, subject: 'Verificatiecode voor je salon', title: 'Bevestig je e-mailadres',
      description: 'Vul deze code in om de registratie van je salon af te ronden.',
      details: [['Verificatiecode', code]],
      footnote: 'Je code is 10 minuten geldig. Heb je deze code niet aangevraagd? Dan kun je deze e-mail negeren.',
    })
    if (sent) return Response.json({ success: true })
  } catch {
    return Response.json({ error: 'Verificatie is tijdelijk niet beschikbaar.' }, { status: 503 })
  }
  return Response.json({ error: 'De code kon niet worden verstuurd. Probeer het over een minuut opnieuw.' }, { status: 502 })
}
