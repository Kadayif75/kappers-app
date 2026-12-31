import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { Check } from 'lucide-react'
import { management } from '@/lib/supabase/management'
import { activeAccessGrant, flexCapacity, flexPlan, flexPricing, hasActiveSubscription, includedPlanFeatures } from '@/lib/subscription'
import { readFlexUsage } from '@/lib/supabase/subscription'
import { platformStripeConfig } from '@/lib/stripeBilling'
import AccountBilling from '../AccountBilling'
import shell from '../barbr.module.css'
import styles from '../setup.module.css'
import CapacityForm from './CapacityForm'
import { euro } from '../studioData'

export const metadata = { title: 'Abonnement | BARBR' }

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ start?: string; betaling?: string }> }) {
  const [{ billing, userId, salon }, { start, betaling }] = await Promise.all([management(), searchParams])
  const active = hasActiveSubscription(billing?.status)
  const access = !active && activeAccessGrant(billing)
  const stripe = platformStripeConfig()
  const usage = await readFlexUsage(userId)
  const current = active && billing?.plan === flexPlan ? flexCapacity({ barbers: billing.extra_barbers, locations: billing.extra_locations }) : undefined
  return <main className={`${shell.overview} ${styles.content}`}>
    <header className={styles.heading}>
      <h1>{active ? 'Je BARBR-abonnement' : 'BARBR-abonnement'}</h1>
    </header>
    {betaling === 'ontvangen' && <p role="status" className={styles.feedback}>{active
      ? 'Je abonnement is actief.' : 'We wachten op de bevestiging van Stripe. Vernieuw deze pagina over een ogenblik.'}</p>}
    {betaling === 'afgebroken' && <p role="status" className={styles.feedback}><Translated value={"Je bent terug uit Stripe. Je kunt verdergaan met je abonnement."} /></p>}
    {!active && <section className={styles.subscriptionCard} aria-labelledby="included-title">
      <div className={styles.subscriptionCardHeader}>
        <h2 id="included-title"><Translated value={"Alles inbegrepen"} /></h2>
        <p><Translated value="Basisabonnement" /> · {euro(flexPricing.base / 100)} <Translated value="per maand incl. btw" /></p>
      </div>
      <ul className={styles.subscriptionFeatures}>
        <li><Check size={16} aria-hidden="true" /><strong><Translated value={"Jijzelf en"} /> {flexPricing.includedBarbers - 1} <Translated value={"medewerkers"} /></strong></li>
        <li><Check size={16} aria-hidden="true" /><strong>{flexPricing.includedLocations} <Translated value={"vestigingen inbegrepen"} /></strong></li>
        {includedPlanFeatures(flexPlan).map(feature => <li key={feature}><Check size={16} aria-hidden="true" />{feature}</li>)}
      </ul>
    </section>}
    {(active || access) && <div className={styles.billing}><AccountBilling billing={billing} portalEnabled={Boolean(stripe?.portal)} /></div>}
    {(!active || current) && <CapacityForm key={current ? `${current.barbers}:${current.locations}` : 'checkout'}
      usage={usage} current={current} setup={start === '1' && !salon} checkoutAvailable={Boolean(stripe?.flex)}
      baseTaxInclusive={!current || Boolean(billing?.base_tax_inclusive)} testMode={stripe?.livemode === false} trialing={billing?.status === 'trialing'} />}
    <div className={`${styles.actions} ${styles.billing}`}>
      {!salon && <Link href="/admin/locaties" className={shell.accountBillingAction}><Translated value={"Salon koppelen"} /></Link>}
      <Link href="/admin/dashboard" className={styles.skip}>{active || access ? 'Naar overzicht' : 'Naar demo'}</Link>
    </div>
  </main>
}
