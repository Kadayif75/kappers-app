import 'server-only'
import { createHmac } from 'node:crypto'
import { createAdminClient } from './supabase/admin'

async function run(operation: 'kapper_set_otp' | 'kapper_verify_otp', email: string, code: string, salonId?: string, loginDevice?: string) {
  const db = createAdminClient()
  const normalized = email.trim().toLowerCase()
  const key = loginDevice ? `login:${loginDevice}:${normalized}` : salonId ? 'booking:' + salonId + ':' + normalized : normalized
  const digest = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update((salonId || loginDevice ? key : 'registration:' + key) + ':' + code.trim()).digest('hex')
  const { data, error } = await db.rpc(operation, { p_email: key, p_digest: digest })
  if (error) throw new Error('Controle van de verificatiecode is niet beschikbaar.')
  return data === true
}

export const deviceOtpStore = {
  set: (account: string, device: string, code: string) => run('kapper_set_otp', account, code, undefined, device),
  verify: (account: string, device: string, code: string) => run('kapper_verify_otp', account, code, undefined, device),
}

export const otpStore = {
  set: (email: string, code: string, salonId?: string) => run('kapper_set_otp', email, code, salonId),
  verify: (email: string, code: string, salonId?: string) => run('kapper_verify_otp', email, code, salonId),
}
