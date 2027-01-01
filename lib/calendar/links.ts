import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

function downloadToken(id: string | number, hash: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  return key ? createHmac('sha256', key).update('booking-calendar-download:' + id + ':' + hash).digest('hex') : ''
}

export function bookingCalendarPath(id: string | number, hash: string) {
  return '/api/calendar/appointment/' + id + '?key=' + downloadToken(id, hash)
}

export function validCalendarToken(candidate: string, id: string, hash: string) {
  const expected = downloadToken(id, hash)
  return expected.length === 64 && /^[0-9a-f]{64}$/.test(candidate) &&
    timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(expected, 'hex'))
}

export const calendarHeaders = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' }

export function calendarResponse(body: string, filename: string) {
  return new Response(body, {
    headers: { ...calendarHeaders, 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="' + filename + '"' },
  })
}
