import 'server-only'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { Language } from './language'

export function cancelBookingPath(id: string | number, token: string, language: Language) {
  return `/cancel-booking/${id}${language === 'nl' ? '' : '?lang=' + language}#${token}`
}

export function cancellationHash(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

type Booking = {
  cancellation_hash: string | null
  booking_time: string
  customer_email: string | null
}

export function reminderCancellationToken(id: string, booking: Booking) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key || !booking.cancellation_hash || !booking.customer_email) return null
  // Bind the link to the current slot and recipient without storing a raw token.
  const data = JSON.stringify([id, new Date(booking.booking_time).toISOString(), booking.customer_email, booking.cancellation_hash])
  return 'reminder-' + createHmac('sha256', key).update('booking-reminder-cancel:' + data).digest('hex')
}

export function validReminderCancellationToken(token: string, id: string, booking: Booking) {
  const expected = reminderCancellationToken(id, booking)
  return expected !== null && token.length === expected.length &&
    timingSafeEqual(Buffer.from(token), Buffer.from(expected))
}
