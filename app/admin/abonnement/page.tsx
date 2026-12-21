import Link from 'next/link'
import { management } from '@/lib/supabase/management'
import { hasActiveSubscription } from '@/lib/subscription'
import AccountBilling from '../AccountBilling'
import shell from '../barbr.module.css'
import styles from '../setup.module.css'
import PlanPreferenceForm from './PlanPreferenceForm'

export const metadata = { title: 'Abonnement | BARBR' }

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const [{ billing, planPreference }, { start }] = await Promise.all([management(), searchParams])
  const active = hasActiveSubscription(billing?.status)
  return <main className={`${shell.overview} ${styles.content}`}>
    <header className={styles.heading}>
      <h1>{active ? 'Je abonnement' : 'Kies je abonnement'}</h1>
      {!active && <p>Je kunt alvast je pakketvoorkeur opslaan. Afsluiten en betalen is momenteel nog niet beschikbaar via BARBR.</p>}
    </header>
    {active ? <div className={styles.billing}>
      <AccountBilling billing={billing}
        portalEnabled={Boolean(process.env.STRIPE_RESTRICTED_KEY?.startsWith('rk_test_') && process.env.STRIPE_PORTAL_CONFIGURATION)} />
    </div> : <PlanPreferenceForm current={planPreference} />}
    <div className={`${styles.actions} ${styles.billing}`}>
      <Link href="/admin/dashboard" className={styles.skip}>{start === '1' ? 'Overslaan voor nu' : 'Naar overzicht'}</Link>
    </div>
  </main>
}
