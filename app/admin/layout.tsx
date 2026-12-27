import { management } from '@/lib/supabase/management'
import { platformStripeConfig } from '@/lib/stripeBilling'
import LiveToast from '@/components/LiveToast'
import AdminShell from './AdminShell'
import { AdminSalonProvider } from './AdminSalonProvider'
import { LanguageProvider } from '@/components/LanguageProvider'
import { serverLanguage } from '@/lib/serverLanguage'
import LogoutButton from './LogoutButton'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { userId, salon, name, email, billing, preferences, platformRole } = await management()
  const language = await serverLanguage(preferences.language)
  return (
    <LanguageProvider initial={language} account key={userId}>
      <AdminShell key={`${userId}:${salon?.id ?? ''}`} salonName={salon?.name || 'Locaties'} needsSalon={!salon}
        accountName={name} email={email} billing={billing} preferences={preferences} platformRole={platformRole}
        billingPortalEnabled={Boolean(billing && platformStripeConfig()?.portal)}
        signOut={<LogoutButton />}>
        {salon ? (
          <AdminSalonProvider salon={salon} userId={userId} key={`${userId}:${salon.id}`}>
            {children}
            {preferences.notifications && <LiveToast salonId={salon.id} />}
          </AdminSalonProvider>
        ) : children}
      </AdminShell>
    </LanguageProvider>
  )
}
