import { redirect } from 'next/navigation'
import { management } from '@/lib/supabase/management'
import SetupOptions from '../SetupOptions'

export const metadata = { title: 'Welkom | BARBR' }

export default async function WelcomePage() {
  if ((await management()).salon) redirect('/admin/dashboard')
  return <SetupOptions welcome />
}
