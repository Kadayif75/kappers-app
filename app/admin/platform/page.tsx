import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import type { SubscriptionPlan } from '@/lib/subscription'
import { PageHeading } from '../StudioUi'
import PlatformTables, { type PlatformAccount, type Salon } from './PlatformTables'
import type { PlatformBilling } from './billing'
import { platformAccount, platformAdminDatabase } from './platformData'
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

export default async function PlatformPage() {
  const db = await platformAdminDatabase()
  const [users, salons, billingRows, plans] = await Promise.all([
    accounts(db),
    allRows((first, last) => db.from('salons')
      .select('id,name,slug,owner_id,kapper_salon_settings(platform_booking_paused),salon_managers(user_id)')
      .eq('salon_managers.role', 'owner')
      .order('name').order('id').range(first, last).returns<Salon[]>()),
    allRows((first, last) => db.from('kapper_billing')
      .select('owner_id,plan,cycle,status,cancel_at_period_end,trial_ends_at,stripe_subscription')
      .order('owner_id').range(first, last)
      .returns<(Omit<PlatformBilling, 'linked'> & { stripe_subscription: string | null })[]>()),
    db.from('barbr_subscription_plans').select('id,name').order('sort_order')
      .returns<Pick<SubscriptionPlan, 'id' | 'name'>[]>().throwOnError(),
  ])
  const billing = billingRows.map(({ stripe_subscription, ...row }) => ({ ...row, linked: Boolean(stripe_subscription) }))
  return <div className={styles.workspace}>
    <PageHeading title="Platformbeheer" description="Beheer salons, accounts en abonnementen van BARBR."
      action={<div className={styles.manageActions}>
        <Link className="button" href="/admin/platform/logboek"><Translated value={"Logboek"} /></Link>
        <Link className="button button-primary" href="/admin/platform/accounts/uitnodigen"><Translated value={"Account uitnodigen"} /></Link>
      </div>} />
    <dl className={styles.totals}>
      <div className="panel"><dt><Translated value={"Actieve abonnementen"} /></dt><dd>{billing.filter(row => row.status === 'active').length}</dd></div>
      <div className="panel"><dt><Translated value={"Proefperiodes"} /></dt><dd>{billing.filter(row => row.status === 'trialing').length}</dd></div>
      <div className="panel"><dt><Translated value={"Betalingsproblemen"} /></dt><dd>{billing.filter(row => row.status === 'past_due' || row.status === 'unpaid').length}</dd></div>
      <div className="panel"><dt><Translated value={"Salons"} /></dt><dd>{salons.length}</dd></div>
      <div className="panel"><dt><Translated value={"Accounts"} /></dt><dd>{users.length}</dd></div>
    </dl>
    <PlatformTables users={users} salons={salons} billing={billing} plans={plans.data} />
  </div>
}
