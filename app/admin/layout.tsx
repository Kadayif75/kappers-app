import { management } from '@/lib/supabase/management'
import LiveToast from '@/components/LiveToast'
import AdminShell from './AdminShell'
import { AdminSalonProvider } from './AdminSalonProvider'
import Locations from './locaties/Locations'
import LogoutButton from './LogoutButton'
import { hasActiveSubscription } from '@/lib/subscription'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { userId, salon, name, email, billing, preferences } = await management()
  return (
    <AdminShell salonName={salon?.name || 'Locaties'} bookingUrl={salon ? `/${encodeURIComponent(salon.slug)}` : undefined}
      accountName={name} email={email} billing={billing} preferences={preferences}
      billingPortalEnabled={Boolean(billing && process.env.STRIPE_RESTRICTED_KEY?.startsWith('rk_test_') && process.env.STRIPE_PORTAL_CONFIGURATION)}
      signOut={<LogoutButton />}>
      {salon ? (
        <AdminSalonProvider salon={salon} userId={userId} key={`${userId}:${salon.id}`}>
          {children}
          {preferences.notifications && <LiveToast salonId={salon.id} />}
        </AdminSalonProvider>
      ) : <Locations locations={[]} canCreateFirstSalon={hasActiveSubscription(billing?.status)} />}
    </AdminShell>
  )
}
