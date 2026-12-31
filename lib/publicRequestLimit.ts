import 'server-only'
import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { createAdminClient } from './supabase/admin'

async function consume(key: string, limit: number, seconds: number) {
  const bucket = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update('rate:' + key).digest('hex')
  const { data } = await createAdminClient().rpc('barbr_take_request', {
    p_bucket: bucket, p_limit: limit, p_window: seconds,
  }).throwOnError()
  return data === true
}

export async function limitPublicRequest(request: Request, action: string, limit: number, seconds: number) {
  // Only trust the address overwritten by the Vercel platform. Other hosts share a fallback budget.
  const ip = process.env.VERCEL === '1' ? request.headers.get('x-vercel-forwarded-for')?.trim() ?? '' : ''
  return checkLimit(action + ':' + (isIP(ip) ? ip : 'shared'), isIP(ip) ? limit : Math.min(limit * 10, 2000), seconds)
}

export function limitEmailRequest(email: string) {
  return checkLimit('verification-email:' + email.toLowerCase(), 4, 3600)
}

export function limitBookingEmailRequest(email: string) {
  return checkLimit('booking-email:' + email.toLowerCase(), 4, 3600)
}

export function limitDeviceCodeRequest(userId: string) {
  return checkLimit('device-login:' + userId, 5, 600)
}

async function checkLimit(key: string, limit: number, seconds: number) {
  try {
    if (await consume(key, limit, seconds)) return null
    return Response.json({ error: 'Te veel aanvragen. Probeer het later opnieuw.' }, {
      status: 429, headers: { 'Retry-After': String(seconds) },
    })
  } catch {
    return Response.json({ error: 'Aanvragen verwerken is tijdelijk niet beschikbaar.' }, { status: 503 })
  }
}
