import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from './server'
import { readAccountPreferences } from '@/lib/accountPreferences'
import { isName } from '@/lib/inputValidation'
import { readPlanNeeds, readPlanPreference } from '@/lib/subscription'
import { isLocalTest } from '@/lib/localTest'
import { platformAvailable } from '@/lib/platform'

export type Salon = { id: string; name: string; slug: string }

export const management = cache(async () => {
  const [db, cookieStore] = await Promise.all([createClient(), cookies()])
  const { data: sessionData } = await db.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) redirect('/login')

  const { data: verified, error } = await db.auth.getClaims(token)
  const userId = verified?.claims.sub
  if (error || !userId) redirect('/login')

  // Pass the verified token explicitly so getUser does not hold the SDK's
  // session lock while PostgREST is reading that same session.
  const [auth, memberships, billing] = await Promise.all([
    db.auth.getUser(token),
    db.from('salon_managers').select('role,salons(id,name,slug)').eq('user_id', userId).order('created_at')
      .returns<{ role: string; salons: Salon | null }[]>(),
    db.from('kapper_billing').select('plan,status,cycle').eq('owner_id', userId).maybeSingle(),
  ])
  const { user } = auth.data
  if (auth.error || user?.id !== userId) redirect('/login')
  if (memberships.error || billing.error) throw new Error('De accountgegevens konden niet worden geladen.')
  const salons = memberships.data.flatMap(row => row.salons ? [row.salons] : [])
  const ownedSalonIds = memberships.data.flatMap(row => row.role === 'owner' && row.salons ? [row.salons.id] : [])
  const selected = cookieStore.get('active-salon')?.value
  const salon = salons.find(item => item.id === selected) ?? salons[0]
  const profile = user.user_metadata
  const fullName = profile.full_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ')
  const name = isName(fullName, 150) ? fullName.trim() : user.email?.split('@')[0] || 'Beheerder'
  const platformRole = platformAvailable() && Boolean(user.email_confirmed_at) && user.app_metadata.barbr_platform_admin === true
  const platformAdmin = platformRole && (isLocalTest() ||
    (verified.claims.aal === 'aal2' && user.factors?.some(factor => factor.factor_type === 'totp' && factor.status === 'verified') === true))
  return { userId: user.id, salon, salons, ownedSalonIds, name, email: user.email, billing: billing.data, platformRole, platformAdmin,
    preferences: readAccountPreferences(profile), planPreference: readPlanPreference(profile.barbr_plan_preference),
    planNeeds: readPlanNeeds(profile.barbr_plan_barbers, profile.barbr_plan_locations) }
})

export async function activeSalon() {
  const { salon } = await management()
  if (!salon) redirect('/admin/locaties')
  return salon
}
