import 'server-only'
import { notFound, redirect } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import { isName } from '@/lib/inputValidation'
import { createAdminClient } from '@/lib/supabase/admin'
import { management } from '@/lib/supabase/management'

export async function platformAdminContext() {
  const { platformRole, platformAdmin, userId } = await management()
  if (!platformRole) notFound()
  if (!platformAdmin) redirect('/admin/platform/verificatie')
  return { db: createAdminClient(), actorId: userId }
}

export async function platformAdminDatabase() {
  return (await platformAdminContext()).db
}

export function isPlatformId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
}

export function primarySalonOwner(owners: { user_id: string; created_at?: string }[]) {
  return [...owners].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.user_id.localeCompare(b.user_id))[0]?.user_id
}

export function accountAccess(user: User) {
  if (user.banned_until && Date.parse(user.banned_until) > Date.now()) return 'Geblokkeerd'
  return user.email_confirmed_at ? 'Actief' : 'Wacht op activatie'
}

export function platformAccount(user: User) {
  const profile = user.user_metadata
  const name = isName(profile.full_name) ? profile.full_name.trim()
    : [profile.first_name, profile.last_name].filter(value => isName(value, 100)).map(value => value.trim()).join(' ')
  return { id: user.id, name, email: user.email, created_at: user.created_at,
    role: user.app_metadata.barbr_platform_admin === true ? 'Platformbeheerder' : 'Gebruiker' }
}
