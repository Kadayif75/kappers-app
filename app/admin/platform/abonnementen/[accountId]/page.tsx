import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { readFlexUsage, readPlanOptions } from '@/lib/supabase/subscription'
import { flexCapacity, flexPlan } from '@/lib/subscription'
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
      .select('plan,cycle,status,cancel_at_period_end,trial_ends_at,stripe_customer,stripe_subscription,extra_barbers,extra_locations')
      .eq('owner_id', user.id).maybeSingle().throwOnError(),
    db.from('salon_managers').select('salons(id,name,slug)').eq('user_id', user.id).eq('role', 'owner')
      .returns<{ salons: { id: string; name: string; slug: string } | null }[]>().throwOnError(),
    readPlanOptions(user.id),
  ])
  const entry = billing.data
  const planId = entry?.plan?.toLowerCase()
  const plan = options.plans.find(item => item.id === planId)
  const usage = plan ? options.usage : await readFlexUsage(user.id)
  const current = entry && planId === flexPlan ? flexCapacity({ barbers: entry.extra_barbers, locations: entry.extra_locations }) : null
  const base = flexCapacity({ barbers: 0, locations: 0 })
  const minimum = { barbers: Math.max(base.barbers, usage.barbers), locations: Math.max(base.locations, usage.locations) }
  const names = new Map(options.plans.map(item => [item.id, item.name]))
  const state = billingStatus(entry ? { status: entry.status, linked: Boolean(entry.stripe_subscription) } : null)
  const locations = salons.data.flatMap(row => row.salons ? [row.salons] : [])
  const stripe = platformStripeConfig()
  const canStart = !entry?.stripe_subscription || entry.status === 'canceled' || entry.status === 'incomplete_expired'
  const manage = managePlatformBilling.bind(null, user.id)

  return <div className={styles.workspace}>
    <Link href="/admin/platform" className={styles.back}><Translated value={"← Terug naar abonnementen"} /></Link>
    <PageHeading title="Abonnementsdetails" description={[user.name, user.email].filter(Boolean).join(' · ') || 'Account zonder profielnaam of e-mailadres'} />
    <div className={styles.detailGrid}>
      <section className="panel" aria-labelledby="account-subscription">
        <h2 id="account-subscription"><Translated value={"Abonnement"} /></h2>
        <dl className={styles.fields}>
          <div><dt><Translated value={"Pakket"} /></dt><dd>{billingPlan(entry?.plan, names)}</dd></div>
          <div><dt><Translated value={"Status"} /></dt><dd><span className={styles.badge} data-status={entry?.status ?? undefined}>{state}</span></dd></div>
          <div><dt><Translated value={"Facturatie"} /></dt><dd>{billingCycle(entry?.cycle)}</dd></div>
          <div><dt><Translated value={"Einde proefperiode"} /></dt><dd>{platformDate(entry?.trial_ends_at)}</dd></div>
          <div><dt><Translated value={"Opzegging"} /></dt><dd>{entry?.status === 'canceled' ? 'Opgezegd' : entry?.cancel_at_period_end
            ? 'Gepland aan het einde van de betaalperiode' : entry?.stripe_subscription ? 'Geen opzegging ingepland' : '—'}</dd></div>
        </dl>
      </section>
      <section className="panel" aria-labelledby="account-capacity">
        <h2 id="account-capacity"><Translated value={"Gebruik en pakketlimieten"} /></h2>
        <dl className={styles.fields}>
          <div><dt><Translated value={"Teamplaatsen in gebruik"} /></dt><dd>{usage.barbers}{current ? ` van ${current.barbers}` : plan ? ` van ${plan.max_barbers}` : ''}</dd></div>
          <div><dt><Translated value={"Vestigingen in gebruik"} /></dt><dd>{usage.locations}{current ? ` van ${current.locations}` : plan ? ` van ${plan.max_locations}` : ''}</dd></div>
        </dl>
        {locations.length ? <ul className={styles.locationLinks}>
          {locations.map(salon => <li key={salon.id}><Link href={'/' + encodeURIComponent(salon.slug)}>{salon.name}</Link></li>)}
        </ul> : <p className={styles.empty}><Translated value={"Dit account heeft nog geen eigen salon."} /></p>}
      </section>
      <section className="panel" aria-labelledby="account-reference">
        <h2 id="account-reference"><Translated value={"Stripe-referenties"} /></h2>
        <dl className={styles.fields}>
          <div><dt><Translated value={"Klantreferentie"} /></dt><dd><code>{entry?.stripe_customer || '—'}</code></dd></div>
          <div><dt><Translated value={"Abonnementsreferentie"} /></dt><dd><code>{entry?.stripe_subscription || '—'}</code></dd></div>
        </dl>
      </section>
      <section className="panel" aria-labelledby="account-profile">
        <h2 id="account-profile"><Translated value={"Account"} /></h2>
        <dl className={styles.fields}>
          <div><dt><Translated value={"E-mailadres"} /></dt><dd>{user.email || '—'}</dd></div>
          <div><dt><Translated value={"Aangemaakt"} /></dt><dd>{platformDate(user.created_at)}</dd></div>
          <div><dt><Translated value={"Rol"} /></dt><dd>{user.role}</dd></div>
        </dl>
        <Link className="button" href={'/admin/platform/accounts/' + user.id}><Translated value={"Account beheren"} /></Link>
      </section>
    </div>
    <section className="panel">
      <h2><Translated value={"Stripe-abonnement beheren"} /></h2>
      {!stripe ? <p><Translated value={"Stripe is nog niet ingericht voor deze omgeving."} /></p> : <>
        <p className={styles.secondaryText}>{stripe.livemode ? 'Productiebetalingen' : 'Stripe-testomgeving'}</p>
        {canStart ? stripe.flex ? <ManagementForm action={manage} operation="checkout" label="Maak betaallink"
          secondary={{ text: 'Maak en mail betaallink', operation: 'send' }}>
          <label><Translated value={"Medewerkers inclusief eigenaar"} /> <input type="number" name="barbers" required min={minimum.barbers} defaultValue={minimum.barbers} /></label>
          <label><Translated value={"Vestigingen"} /> <input type="number" name="locations" required min={minimum.locations} defaultValue={minimum.locations} /></label>
          <p><Translated value={"€ 5,00 per maand inclusief btw. Extra medewerkers € 1,00 en extra vestigingen € 0,50 per maand, exclusief btw."} /></p>
        </ManagementForm> : <p><Translated value={"Stel eerst de BARBR-tarieven in Stripe in."} /></p> : <>
          {current && stripe.flex && (entry.status === 'active' || entry.status === 'trialing') && !entry.cancel_at_period_end &&
            <details className={styles.confirm}>
              <summary><Translated value={"Aantallen wijzigen"} /></summary>
              <ManagementForm action={manage} operation="change" label="Bevestig wijziging">
                <input type="hidden" name="oldBarbers" value={current.barbers} />
                <input type="hidden" name="oldLocations" value={current.locations} />
                <label><Translated value={"Medewerkers inclusief eigenaar"} /> <input type="number" name="barbers" required min={minimum.barbers} defaultValue={Math.max(current.barbers, minimum.barbers)} /></label>
                <label><Translated value={"Vestigingen"} /> <input type="number" name="locations" required min={minimum.locations} defaultValue={Math.max(current.locations, minimum.locations)} /></label>
                <p><Translated value={"Uitbreidingen worden over het resterende deel van de betaalperiode verrekend."} /></p>
                <label><input type="checkbox" name="confirmed" required /> <Translated value={"De klant is akkoord met de aangepaste aantallen en kosten."} /></label>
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
