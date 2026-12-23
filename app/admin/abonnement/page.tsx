import Link from 'next/link'
import { management } from '@/lib/supabase/management'
import { hasActiveSubscription } from '@/lib/subscription'
import { readPlanOptions } from '@/lib/supabase/subscription'
import { stripeTestConfig } from '@/lib/stripeBilling'
import AccountBilling from '../AccountBilling'
import shell from '../barbr.module.css'
import styles from '../setup.module.css'
import PlanPreferenceForm from './PlanPreferenceForm'

export const metadata = { title: 'Abonnement | BARBR' }

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ start?: string; vergelijk?: string; betaling?: string }> }) {
  const [{ billing, userId, salon, planPreference, planNeeds }, { start, vergelijk, betaling }] = await Promise.all([management(), searchParams])
  const active = hasActiveSubscription(billing?.status)
  const testCheckout = !active && Boolean(stripeTestConfig())
  const showPlans = !active || vergelijk === '1'
  const options = showPlans ? await readPlanOptions(userId) : null
  const continueToSalon = start === '1' && !salon
  return <main className={`${shell.overview} ${showPlans ? styles.planContent : styles.content}`}>
    <header className={styles.heading}>
      <h1>{showPlans ? 'Welk pakket past bij je salon?' : 'Je abonnement'}</h1>
      {showPlans && <p>Vergelijk de vier pakketten op basis van je team en vestigingen. {testCheckout
        ? 'Je kunt daarna een testbetaling doen via Stripe.' : 'Je kunt je keuze opslaan als voorkeur.'}</p>}
    </header>
    {betaling === 'ontvangen' && <p role="status" className={styles.feedback}>{active
      ? 'Je testabonnement is actief.' : 'We wachten op de bevestiging van Stripe. Vernieuw deze pagina over een ogenblik.'}</p>}
    {betaling === 'afgebroken' && <p role="status" className={styles.feedback}>Je bent terug uit Stripe. Je kunt je pakketkeuze hervatten.</p>}
    {options ? <PlanPreferenceForm current={planPreference} previous={planNeeds} plans={options.plans}
      usage={options.usage} continueToSalon={continueToSalon} testCheckout={testCheckout} /> : <div className={styles.billing}>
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
