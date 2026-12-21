import Link from 'next/link'
import { management } from '@/lib/supabase/management'
import { hasActiveSubscription } from '@/lib/subscription'
import { readPlanOptions } from '@/lib/supabase/subscription'
import AccountBilling from '../AccountBilling'
import shell from '../barbr.module.css'
import styles from '../setup.module.css'
import PlanPreferenceForm from './PlanPreferenceForm'

export const metadata = { title: 'Abonnement | BARBR' }

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ start?: string; vergelijk?: string }> }) {
  const [{ billing, userId, salon, planPreference, planNeeds }, { start, vergelijk }] = await Promise.all([management(), searchParams])
  const active = hasActiveSubscription(billing?.status)
  const showPlans = !active || vergelijk === '1'
  const options = showPlans ? await readPlanOptions(userId) : null
  const continueToSalon = start === '1' && !salon
  return <main className={`${shell.overview} ${styles.content}`}>
    <header className={styles.heading}>
      <h1>{showPlans ? 'Welk pakket past bij je salon?' : 'Je abonnement'}</h1>
      {showPlans && <p>We vergelijken de vier pakketten op basis van je team en vestigingen. Je keuze wordt opgeslagen als voorkeur totdat de Stripe-checkout beschikbaar is.</p>}
    </header>
    {options ? <PlanPreferenceForm current={planPreference} previous={planNeeds} plans={options.plans}
      usage={options.usage} continueToSalon={continueToSalon} /> : <div className={styles.billing}>
      <AccountBilling billing={billing}
        portalEnabled={Boolean(process.env.STRIPE_RESTRICTED_KEY?.startsWith('rk_test_') && process.env.STRIPE_PORTAL_CONFIGURATION)} />
      <Link href="/admin/abonnement?vergelijk=1" className={styles.skip}>Pakketten vergelijken</Link>
    </div>}
    <div className={`${styles.actions} ${styles.billing}`}>
      {!showPlans && continueToSalon && <Link href="/admin/locaties" className={shell.accountBillingAction}>Salon instellen</Link>}
      <Link href="/admin/dashboard" className={styles.skip}>{start === '1' ? 'Overslaan voor nu' : 'Naar overzicht'}</Link>
    </div>
  </main>
}
