import { notFound, redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { management } from '@/lib/supabase/management'
import { hasActiveSubscription } from '@/lib/subscription'
import { PageHeading } from '../StudioUi'
import PlatformTables, { type Billing, type PlatformAccount, type Salon } from './PlatformTables'
import styles from './platform.module.css'

export const metadata = { title: 'Platformbeheer | BARBR' }

type AdminClient = ReturnType<typeof createAdminClient>
const pageSize = 100

async function accounts(db: AdminClient) {
  const rows: PlatformAccount[] = []
  for (let page = 1; page; ) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: pageSize })
    if (error) throw error
    for (const user of data.users) rows.push({
      id: user.id, email: user.email, created_at: user.created_at,
      role: user.app_metadata.barbr_platform_admin === true ? 'Platformbeheerder' : 'Gebruiker',
    })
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
  const { platformRole, platformAdmin } = await management()
  if (!platformRole) notFound()
  if (!platformAdmin) redirect('/admin/platform/verificatie')

  const db = createAdminClient()
  const [users, salons, billing] = await Promise.all([
    accounts(db),
    allRows((first, last) => db.from('salons').select('id,name,slug,owner_id,kapper_salon_settings(platform_booking_paused)')
      .order('name').order('id').range(first, last).returns<Salon[]>()),
    allRows((first, last) => db.from('kapper_billing').select('owner_id,plan,cycle,status')
      .order('owner_id').range(first, last).returns<Billing[]>()),
  ])
  return <div className={styles.workspace}>
    <PageHeading title="Platformbeheer" description="Beheer salons, accounts en abonnementen van BARBR." />
    <dl className={styles.totals}>
      <div className="panel"><dt>Salons</dt><dd>{salons.length}</dd></div>
      <div className="panel"><dt>Accounts</dt><dd>{users.length}</dd></div>
      <div className="panel"><dt>Actieve abonnementen</dt><dd>{billing.filter(row => hasActiveSubscription(row.status)).length}</dd></div>
    </dl>
    <PlatformTables users={users} salons={salons} billing={billing} />
  </div>
}
