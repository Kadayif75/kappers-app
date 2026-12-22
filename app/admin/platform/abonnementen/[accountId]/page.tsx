import Link from 'next/link'
import { notFound } from 'next/navigation'
import { readPlanOptions } from '@/lib/supabase/subscription'
import { planFits } from '@/lib/subscription'
import { platformStripeConfig } from '@/lib/stripeBilling'
import { PageHeading } from '../../../StudioUi'
import { billingCycle, billingPlan, billingStatus, platformDate } from '../../billing'
import { isPlatformId, platformAccount, platformAdminDatabase } from '../../platformData'
import { managePlatformBilling } from '../../stripeActions'
import ManagementForm from '../../ManagementForm'
import styles from '../../platform.module.css'

export const metadata = { title: 'Abonnementsdetails | BARBR' }

export default async function PlatformSubscriptionPage({ params }: { params: Promise<{ accountId: string }> }) {
  const db = await platformAdminDatabase()
  const { accountId } = await params
  if (!isPlatformId(accountId)) notFound()

  const account = await db.auth.admin.getUserById(accountId)
  if (account.error?.status === 404) notFound()
  if (account.error) throw new Error('Het account kon niet worden geladen.')
  if (!account.data.user) notFound()
  const user = platformAccount(account.data.user)

  const [billing, salons, options] = await Promise.all([
    db.from('kapper_billing')
      .select('plan,cycle,status,cancel_at_period_end,trial_ends_at,stripe_customer,stripe_subscription')
      .eq('owner_id', user.id).maybeSingle().throwOnError(),
    db.from('salon_managers').select('salons(id,name,slug)').eq('user_id', user.id).eq('role', 'owner')
      .returns<{ salons: { id: string; name: string; slug: string } | null }[]>().throwOnError(),
    readPlanOptions(user.id),
  ])
  const entry = billing.data
  const planId = entry?.plan?.toLowerCase()
  const plan = options.plans.find(item => item.id === planId)
  const names = new Map(options.plans.map(item => [item.id, item.name]))
  const state = billingStatus(entry ? { status: entry.status, linked: Boolean(entry.stripe_subscription) } : null)
  const locations = salons.data.flatMap(row => row.salons ? [row.salons] : [])
  const stripe = platformStripeConfig()
  const canStart = !entry?.stripe_subscription || entry.status === 'canceled' || entry.status === 'incomplete_expired'
  const manage = managePlatformBilling.bind(null, user.id)
  const availablePlans = options.plans.filter(item => planFits(item, options.usage))

  return <div className={styles.workspace}>
    <Link href="/admin/platform" className={styles.back}>← Terug naar abonnementen</Link>
    <PageHeading title="Abonnementsdetails" description={[user.name, user.email].filter(Boolean).join(' · ') || 'Account zonder profielnaam of e-mailadres'} />
    <div className={styles.detailGrid}>
      <section className="panel" aria-labelledby="account-subscription">
        <h2 id="account-subscription">Abonnement</h2>
        <dl className={styles.fields}>
          <div><dt>Pakket</dt><dd>{billingPlan(entry?.plan, names)}</dd></div>
          <div><dt>Status</dt><dd><span className={styles.badge} data-status={entry?.status ?? undefined}>{state}</span></dd></div>
          <div><dt>Facturatie</dt><dd>{billingCycle(entry?.cycle)}</dd></div>
          <div><dt>Einde proefperiode</dt><dd>{platformDate(entry?.trial_ends_at)}</dd></div>
          <div><dt>Opzegging</dt><dd>{entry?.status === 'canceled' ? 'Opgezegd' : entry?.cancel_at_period_end
            ? 'Gepland aan het einde van de betaalperiode' : entry?.stripe_subscription ? 'Geen opzegging ingepland' : '—'}</dd></div>
        </dl>
      </section>
      <section className="panel" aria-labelledby="account-capacity">
        <h2 id="account-capacity">Gebruik en pakketlimieten</h2>
        <dl className={styles.fields}>
          <div><dt>Teamplaatsen in gebruik</dt><dd>{options.usage.barbers}{plan && ` van ${plan.max_barbers}`}</dd></div>
          <div><dt>Vestigingen in gebruik</dt><dd>{options.usage.locations}{plan && ` van ${plan.max_locations}`}</dd></div>
        </dl>
        {locations.length ? <ul className={styles.locationLinks}>
          {locations.map(salon => <li key={salon.id}><Link href={'/' + encodeURIComponent(salon.slug)}>{salon.name}</Link></li>)}
        </ul> : <p className={styles.empty}>Dit account heeft nog geen eigen salon.</p>}
      </section>
      <section className="panel" aria-labelledby="account-reference">
        <h2 id="account-reference">Stripe-referenties</h2>
        <dl className={styles.fields}>
          <div><dt>Klantreferentie</dt><dd><code>{entry?.stripe_customer || '—'}</code></dd></div>
          <div><dt>Abonnementsreferentie</dt><dd><code>{entry?.stripe_subscription || '—'}</code></dd></div>
        </dl>
      </section>
      <section className="panel" aria-labelledby="account-profile">
        <h2 id="account-profile">Account</h2>
        <dl className={styles.fields}>
          <div><dt>E-mailadres</dt><dd>{user.email || '—'}</dd></div>
          <div><dt>Aangemaakt</dt><dd>{platformDate(user.created_at)}</dd></div>
          <div><dt>Rol</dt><dd>{user.role}</dd></div>
        </dl>
        <Link className="button" href={'/admin/platform/accounts/' + user.id}>Account beheren</Link>
      </section>
    </div>
    <section className="panel">
      <h2>Stripe-abonnement beheren</h2>
      {!stripe ? <p>Stripe is nog niet ingericht voor deze omgeving.</p> : <>
        <p className={styles.secondaryText}>{stripe.livemode ? 'Productiebetalingen' : 'Stripe-testomgeving'}</p>
        {canStart ? <ManagementForm action={manage} operation="checkout" label="Maak betaallink"
          secondary={{ text: 'Maak en mail betaallink', operation: 'send' }}>
          <label>Pakket <select name="plan" required defaultValue="">
            <option value="" disabled>Kies een pakket</option>
            {availablePlans.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label>Facturatie <select name="cycle" defaultValue="month">
            <option value="month">Maandelijks</option><option value="year">Jaarlijks</option>
          </select></label>
          <p>Stripe activeert het pakket nadat de klant de betaling heeft bevestigd.</p>
        </ManagementForm> : <>
          {(entry.status === 'active' || entry.status === 'trialing') && !entry.cancel_at_period_end &&
            <details className={styles.confirm}>
              <summary>Pakket wijzigen</summary>
              <ManagementForm action={manage} operation="change" label="Bevestig pakketwijziging">
                <label>Nieuw pakket <select name="plan" required defaultValue="">
                  <option value="" disabled>Kies een pakket</option>
                  {availablePlans.filter(item => item.id !== planId).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></label>
                <p>Het nieuwe pakket gaat direct in. Het factureringsritme blijft gelijk. Het nieuwe tarief geldt bij de volgende factuur.</p>
              </ManagementForm>
            </details>}
          <details className={styles.confirm}>
            <summary>{entry.cancel_at_period_end ? 'Opzegging intrekken' : 'Abonnement opzeggen'}</summary>
            <ManagementForm action={manage} operation={entry.cancel_at_period_end ? 'resume' : 'cancel'}
              label={entry.cancel_at_period_end ? 'Bevestig intrekken' : 'Plan opzegging'}>
              <p>{entry.cancel_at_period_end ? 'Het abonnement wordt op de normale datum verlengd.'
                : 'Het abonnement loopt door tot het einde van de huidige betaalperiode.'}</p>
            </ManagementForm>
          </details>
        </>}
      </>}
    </section>
  </div>
}
