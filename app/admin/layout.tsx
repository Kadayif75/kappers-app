import { management } from '@/lib/supabase/management'
import LiveToast from '@/components/LiveToast'
import AdminShell from './AdminShell'
import { AdminSalonProvider } from './AdminSalonProvider'
import LogoutButton from './LogoutButton'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { userId, salon, name, email, billing, preferences, platformRole } = await management()
  return (
    <AdminShell salonName={salon?.name || 'Locaties'} bookingUrl={salon ? `/${encodeURIComponent(salon.slug)}` : undefined}
      accountName={name} email={email} billing={billing} preferences={preferences} platformRole={platformRole}
      billingPortalEnabled={Boolean(billing && process.env.STRIPE_RESTRICTED_KEY?.startsWith('rk_test_') && process.env.STRIPE_PORTAL_CONFIGURATION)}
      signOut={<LogoutButton />}>
      {salon ? (
        <AdminSalonProvider salon={salon} userId={userId} key={`${userId}:${salon.id}`}>
          {children}
          {preferences.notifications && <LiveToast salonId={salon.id} />}
        </AdminSalonProvider>
      ) : children}
    </AdminShell>
  )
}
