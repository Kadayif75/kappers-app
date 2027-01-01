import { timingSafeEqual } from 'node:crypto'
import { runAppointmentReminders } from '@/lib/runAppointmentReminders'

export const maxDuration = 60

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
  const result = await runAppointmentReminders()
  return Response.json(result.stats ?? { error: result.error }, {
    headers: { 'Cache-Control': 'no-store' }, status: !result.stats || result.stats.failed ? 503 : 200,
  })
}
