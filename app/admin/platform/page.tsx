import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import type { SubscriptionPlan } from '@/lib/subscription'
import { PageHeading } from '../StudioUi'
import PlatformTables, { type PlatformAccount, type Salon } from './PlatformTables'
import type { PlatformBilling } from './billing'
import { platformAccount, platformAdminDatabase, primarySalonOwner } from './platformData'
import styles from './platform.module.css'

export const metadata = { title: 'Platformbeheer | BARBR' }

type AdminClient = ReturnType<typeof createAdminClient>
const pageSize = 100

async function accounts(db: AdminClient) {
  const rows: PlatformAccount[] = []
  for (let page = 1; page; ) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: pageSize })
    if (error) throw error
    rows.push(...data.users.map(platformAccount))
    page = data.nextPage ?? 0
  }
  return rows
}

async function allRows<T>(read: (first: number, last: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = []
  for (let offset = 0; ; offset += pageSize) {
    const result = await read(offset, offset + pageSize - 1)
    if (result.error || !result.data) throw new Error('De platformgegevens konden niet worden geladen.')
    rows.push(...result.data)
    if (result.data.length < pageSize) return rows
  }
}

export default async function PlatformPage({ searchParams }: { searchParams: Promise<{ tab?: string; result?: string; filter?: string }> }) {
  const db = await platformAdminDatabase()
  const now = new Date()
  const week = new Date(now.getTime() - 7 * 86400_000).toISOString()
  const nextWeek = new Date(now.getTime() + 7 * 86400_000).toISOString()
  const [{ tab, result, filter }, users, salons, billingRows, plans, grants, booked, health] = await Promise.all([
    searchParams,
    accounts(db),
    allRows((first, last) => db.from('salons')
      .select('id,name,slug,platform_archived_at,kapper_salon_settings(platform_booking_paused,booking_enabled),salon_managers(user_id,created_at)')
      .eq('salon_managers.role', 'owner')
      .order('name').order('id').range(first, last).returns<Omit<Salon, 'owner_id'>[]>()),
    allRows((first, last) => db.from('kapper_billing')
      .select('owner_id,plan,cycle,status,cancel_at_period_end,trial_ends_at,stripe_subscription')
      .order('owner_id').range(first, last)
      .returns<(Omit<PlatformBilling, 'linked'> & { stripe_subscription: string | null })[]>()),
    db.from('barbr_subscription_plans').select('id,name').order('sort_order')
      .returns<Pick<SubscriptionPlan, 'id' | 'name'>[]>().throwOnError(),
    allRows((first, last) => db.from('barbr_account_access_grants').select('owner_id,expires_at')
      .gt('expires_at', new Date().toISOString()).order('owner_id').range(first, last)
      .returns<{ owner_id: string; expires_at: string }[]>()),
    db.from('bookings').select('id', { head: true, count: 'exact' }).gte('created_at', week).throwOnError(),
    db.from('barbr_platform_health').select('operation,last_run_at,last_error_at')
      .returns<{ operation: string; last_run_at: string; last_error_at: string | null }[]>().throwOnError(),
  ])
  const billing = billingRows.map(({ stripe_subscription, ...row }) => ({ ...row, linked: Boolean(stripe_subscription) }))
  const salonRows = salons.map(salon => ({ ...salon, owner_id: primarySalonOwner(salon.salon_managers) ?? null }))
  const due = billing.filter(row => row.status === 'past_due' || row.status === 'unpaid').length
  const ends = grants.filter(row => Date.parse(row.expires_at) <= Date.parse(nextWeek)).length
  const errors = health.data.filter(entry => entry.last_run_at === entry.last_error_at).length
  const ownerless = salonRows.filter(salon => !salon.owner_id && !salon.platform_archived_at).length
  return <div className={styles.workspace}>
    <PageHeading title="Platformbeheer" description="Beheer salons, accounts en abonnementen van BARBR."
      action={<div className={styles.manageActions}>
        <Link className="button" href="/admin/platform/systeem">Platformstatus</Link>
        <Link className="button" href="/admin/platform/logboek"><Translated value={"Logboek"} /></Link>
        <Link className="button button-primary" href="/admin/platform/accounts/uitnodigen"><Translated value={"Account uitnodigen"} /></Link>
      </div>} />
    {result === 'salon-deleted' && <p role="status"><Translated value="De salon is definitief verwijderd." /></p>}
    <dl className={styles.totals}>
      <div className="panel"><dt><Translated value={"Actieve abonnementen"} /></dt><dd>{billing.filter(row => row.status === 'active').length}</dd></div>
      <div className="panel"><dt><Translated value={"Proefperiodes"} /></dt><dd>{billing.filter(row => row.status === 'trialing').length}</dd></div>
      <div className="panel"><dt><Translated value="Gratis toegang" /></dt><dd>{grants.length}</dd></div>
      <div className="panel"><dt>Nieuwe afspraken · 7 dagen</dt><dd>{booked.count ?? 0}</dd></div>
      <div className="panel"><dt><Translated value={"Salons"} /></dt><dd>{salons.length}</dd></div>
      <div className="panel"><dt><Translated value={"Accounts"} /></dt><dd>{users.length}</dd></div>
    </dl>
    <section className="panel">
      <h2>Op te volgen</h2>
      <ul className={styles.issueList}>
        <li><span>Betalingsproblemen</span><Link href="/admin/platform?tab=abonnementen&filter=payment">{due} bekijken</Link></li>
        <li><span>Gratis toegang verloopt binnen 7 dagen</span><Link href="/admin/platform?tab=abonnementen&filter=expiring">{ends} bekijken</Link></li>
        <li><span>Vestigingen zonder eigenaar</span><Link href="/admin/platform?tab=salons&filter=ownerless">{ownerless} bekijken</Link></li>
        <li><span>Koppelingen waarvan de laatste verwerking is mislukt</span><Link href="/admin/platform/systeem">{errors} bekijken</Link></li>
      </ul>
    </section>
    <PlatformTables key={tab + ':' + filter} users={users} salons={salonRows} billing={billing} plans={plans.data}
      initialTab={tab === 'accounts' ? 'Accounts' : tab === 'salons' ? 'Salons' : 'Abonnementen'} grants={grants}
      initialFilter={filter === 'payment' || filter === 'ownerless' || filter === 'expiring' ? filter : ''}
      grantDeadline={nextWeek} />
  </div>
}
