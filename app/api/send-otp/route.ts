import { readApiJson } from '@/lib/apiRequestPolicy'
import { randomInt } from 'node:crypto'
import { canReceiveEmail, mailConfig, sendMail } from '@/lib/mail'
import { otpStore } from '@/lib/otpStore'
import { readSchedule, validChoice } from '@/lib/bookingSchedule'
import { limitEmailRequest, limitPublicRequest } from '@/lib/publicRequestLimit'
import { requestLanguage } from '@/lib/language'
import { bookingCopy } from '@/lib/bookingCopy'
import { appointmentMail } from '@/lib/appointmentMailCopy'

export async function POST(request: Request) {
  const body = await readApiJson(request)
  const booking = body?.booking
  const language = booking ? requestLanguage(request) : 'nl'
  const copy = bookingCopy[language]
  const mail = appointmentMail[language]
  if (!mailConfig()) return Response.json({ error: copy.mailUnavailable }, { status: 503 })
  if (booking !== undefined && (!validChoice(booking) || typeof booking.booking_time !== 'string')) {
    return Response.json({ error: copy.invalidSelection }, { status: 400 })
  }
  const limit = await limitPublicRequest(request, 'send-code', 10, 600)
  if (limit) return limit
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!await canReceiveEmail(email)) {
    return Response.json({ error: copy.invalidEmail }, { status: 400 })
  }

  const code = randomInt(100000, 1000000).toString()
  try {
    if (booking) {
      const schedule = await readSchedule(booking)
      if (!schedule?.slots.some(slot => slot.booking_time === booking.booking_time)) {
        return Response.json({ error: copy.slotTaken }, { status: 409 })
      }
    }
    const emailLimit = await limitEmailRequest(email)
    if (emailLimit) return emailLimit
    if (!await otpStore.set(email, code, booking?.salon_id)) {
      return Response.json({ error: copy.waitCode }, { status: 429 })
    }
    const sent = await sendMail({
      to: email, language, subject: booking ? mail.codeSubject : 'Verificatiecode voor je salon', title: mail.codeTitle,
      description: booking ? mail.codeDescription
        : 'Vul deze code in om je BARBR-account aan te maken.',
      code: { label: mail.codeLabel, value: code },
      footnote: mail.codeNote,
    })
    if (sent) return Response.json({ success: true })
  } catch {
    return Response.json({ error: copy.mailUnavailable }, { status: 503 })
  }
  return Response.json({ error: copy.codeError }, { status: 502 })
}
