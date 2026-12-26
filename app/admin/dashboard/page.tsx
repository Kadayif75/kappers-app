import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { hasActiveSubscription } from '@/lib/subscription'
import { readBookings, readTeam } from '@/lib/supabase/reads'
import { day, summarize } from './overviewData'
import { management } from '@/lib/supabase/management'
import DashboardView from './DashboardView'
import LiveOverview from './LiveOverview'
import SetupOptions from '../SetupOptions'
import { demoHome } from '../adminRoutes'

export async function generateMetadata() {
  const { salon } = await management()
  return { title: `Dashboard | ${salon?.name ?? 'BARBR'}` }
}

export default async function DashboardPage({ searchParams }: {
  searchParams: Promise<{ weergave?: string; eigen?: string }>
}) {
  const [{ salon, name, billing }, { weergave, eigen }] = await Promise.all([management(), searchParams])
  if (!hasActiveSubscription(billing?.status) && (!salon || eigen !== '1')) redirect(demoHome)
  if (!salon) return <SetupOptions />
  if (weergave === 'widgets') {
    return <div className="bg-[var(--bg)] text-[var(--text)]"><DashboardView salonId={salon.id} /></div>
  }
  const db = await createClient()
  const date = new Date()
  const initialData = await Promise.all([
    readBookings(db, { salonId: salon.id }),
    readTeam(db, salon.id, false),
    db.from('waitlist').select('id', { count: 'exact', head: true })
      .eq('salon_id', salon.id).eq('day', day.format(date)).is('served_at', null).throwOnError(),
  ]).then(([bookings, team, waiting]) => summarize(bookings, team.employees, date, waiting.count ?? 0))
    .catch(() => null)
  return <LiveOverview accountName={name} salonName={salon.name} key={salon.id} salonId={salon.id} initialData={initialData} initialDate={date.toISOString()} />
}
