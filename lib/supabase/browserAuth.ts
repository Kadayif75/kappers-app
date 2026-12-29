import { createClient as createIsolatedClient } from '@supabase/supabase-js'
import type { AccountPreferences } from '@/lib/accountPreferences'
import { createClient } from './client'

export const accountAuthConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)

function isolatedAuth(storageKey: string) {
  return createIsolatedClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey },
  }).auth
}

export function watchAccount(listener: (event: 'ready' | 'recovery' | 'ended' | 'changed', userId: string | null) => void) {
  const { data: { subscription } } = createClient().auth.onAuthStateChange((event, session) => {
    listener(event === 'INITIAL_SESSION' ? 'ready' : event === 'PASSWORD_RECOVERY' ? 'recovery'
      : event === 'SIGNED_OUT' ? 'ended' : 'changed', session?.user.id ?? null)
  })
  return () => subscription.unsubscribe()
}

export async function saveAccountPreferences({ fullName, language, theme, startPage, notifications }: {
  fullName?: string
} & Partial<Pick<AccountPreferences, 'language' | 'theme' | 'startPage' | 'notifications'>>) {
  const { error } = await createClient().auth.updateUser({ data: {
    full_name: fullName, barbr_language: language, barbr_theme: theme,
    barbr_start_page: startPage, barbr_dashboard_notifications: notifications,
  } })
  return { ok: !error }
}

export async function signOutAccount(scope?: 'global' | 'local') {
  const { error } = await createClient().auth.signOut(scope ? { scope } : undefined)
  return { ok: !error }
}

export async function requestPasswordReset(email: string, redirectTo: string) {
  const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo })
  return { ok: !error }
}

export async function setRecoveredPassword(password: string, token: string | null, invitation: boolean) {
  const auth = token ? isolatedAuth('barbr-password-recovery') : createClient().auth
  if (token) {
    const { error, data } = await auth.verifyOtp({ type: invitation ? 'invite' : 'recovery', token_hash: token })
    if (error || !data.session) return 'invalid-link'
  }
  const { error } = await auth.updateUser({ password })
  await auth.signOut({ scope: 'local' })
  return error ? 'save-failed' : 'saved'
}

export async function changeAccountPassword(email: string, current: string, password: string) {
  const auth = isolatedAuth('barbr-password-check')
  const { error: checkError } = await auth.signInWithPassword({ email, password: current })
  if (checkError) return 'check-failed'
  const { error: signOutError } = await auth.signOut({ scope: 'local' })
  if (signOutError) return 'session-failed'
  const { error } = await createClient().auth.updateUser({ password, current_password: current })
  return error ? 'save-failed' : 'saved'
}

export async function prepareVerification(): Promise<{ id: string; qr?: string }> {
  const { mfa } = createClient().auth
  const { data, error } = await mfa.listFactors()
  if (error) throw error
  const verified = data.totp[0]
  if (verified) return { id: verified.id }
  for (const candidate of data.all) {
    if (candidate.factor_type === 'totp' && candidate.status === 'unverified') {
      const { error: removalError } = await mfa.unenroll({ factorId: candidate.id })
      if (removalError) throw removalError
    }
  }
  const enrolled = await mfa.enroll({ factorType: 'totp', issuer: 'BARBR' })
  if (enrolled.error) throw enrolled.error
  return { id: enrolled.data.id, qr: enrolled.data.totp.qr_code }
}

export async function verifyAccount(factorId: string, code: string) {
  const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId, code })
  return { ok: !error }
}
