import { readApiJson } from '@/lib/apiRequestPolicy'
import { randomInt } from 'node:crypto'
import { canReceiveEmail, mailConfig, sendMail } from '@/lib/mail'
import { otpStore } from '@/lib/otpStore'
import { limitEmailRequest, limitPublicRequest } from '@/lib/publicRequestLimit'
import { bookingCopy } from '@/lib/bookingCopy'

export async function POST(request: Request) {
  const body = await readApiJson(request)
  if (body?.booking !== undefined) {
    return Response.json({ error: 'Vernieuw de boekingspagina om je afspraak direct te bevestigen.' }, { status: 410 })
  }
  const copy = bookingCopy.nl
  if (!mailConfig()) return Response.json({ error: copy.mailUnavailable }, { status: 503 })
  const limit = await limitPublicRequest(request, 'send-code', 10, 600)
  if (limit) return limit
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!await canReceiveEmail(email)) {
    return Response.json({ error: copy.invalidEmail }, { status: 400 })
  }

  const code = randomInt(100000, 1000000).toString()
  try {
    const emailLimit = await limitEmailRequest(email)
    if (emailLimit) return emailLimit
    if (!await otpStore.set(email, code)) {
      return Response.json({ error: copy.waitCode }, { status: 429 })
    }
    const sent = await sendMail({
      to: email, language: 'nl', subject: 'Verificatiecode voor je salon', title: 'Bevestig je e-mailadres',
      description: 'Vul deze code in om je BARBR-account aan te maken.',
      code: { label: 'Verificatiecode', value: code },
      footnote: 'Je code is 10 minuten geldig. Heb je deze code niet aangevraagd? Dan kun je deze e-mail negeren.',
    })
    if (sent) return Response.json({ success: true })
  } catch {
    return Response.json({ error: copy.mailUnavailable }, { status: 503 })
  }
  return Response.json({ error: copy.codeError }, { status: 502 })
}
