import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { createClient as createSupabase, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { createAdminClient } from './admin'
import { createClient } from './server'

const deviceCookie = 'barbr-login-device'
const trustSeconds = 30 * 24 * 60 * 60

export function createPasswordClient() {
  return createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  })
}

export async function deviceLoginEnforced() {
  const { data } = await createAdminClient().from('barbr_device_login_policy')
    .select('enforced_at').eq('id', true).single().throwOnError()
  return Boolean(data?.enforced_at)
}

export async function loginBrowser() {
  const store = await cookies()
  const existing = store.get(deviceCookie)?.value ?? ''
  const value = /^[A-Za-z0-9_-]{43}$/.test(existing) ? existing : randomBytes(32).toString('base64url')
  return {
    hash: createHash('sha256').update(value).digest('hex'),
    remember() {
      store.set(deviceCookie, value, {
        path: '/', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: trustSeconds,
      })
    },
  }
}

export async function knownLoginBrowser(userId: string, hash: string) {
  const { data } = await createAdminClient().from('barbr_login_devices').select('user_id')
    .eq('user_id', userId).eq('device_hash', hash).gt('expires_at', new Date().toISOString()).maybeSingle().throwOnError()
  return Boolean(data)
}

export async function finishDeviceLogin(auth: SupabaseClient['auth'], session: Session, browser: Awaited<ReturnType<typeof loginBrowser>>) {
  const { data, error } = await auth.getClaims(session.access_token)
  if (error || typeof data?.claims.session_id !== 'string' || data.claims.sub !== session.user.id) {
    throw new Error('Invalid login session')
  }

  const db = createAdminClient()
  const now = new Date()
  await db.from('barbr_login_devices').delete().lt('expires_at', now.toISOString()).throwOnError()
  await db.from('barbr_login_devices').upsert({
    user_id: session.user.id, device_hash: browser.hash,
    expires_at: new Date(now.getTime() + trustSeconds * 1000).toISOString(),
  }).throwOnError()
  await db.from('barbr_verified_login_sessions').insert({ session_id: data.claims.session_id }).throwOnError()

  // The Auth tokens stay on the server until this session has been approved.
  const result = await (await createClient()).auth.setSession({
    access_token: session.access_token, refresh_token: session.refresh_token,
  })
  if (result.error) throw result.error
  browser.remember()
}
