import { redirect } from 'next/navigation'
import { management } from '@/lib/supabase/management'
import { hasSubscriptionAccess } from '@/lib/subscription'
import { demoHome } from '../adminRoutes'
import SetupOptions from '../SetupOptions'

export const metadata = { title: 'Welkom | BARBR' }

export default async function WelcomePage() {
  const { salon, billing } = await management()
  if (!hasSubscriptionAccess(billing)) redirect(demoHome)
  if (salon) redirect('/admin/dashboard')
  return <SetupOptions welcome />
}
