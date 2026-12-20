import { createClient } from '@/lib/supabase/server'
import { readBookings, readTeam } from '@/lib/supabase/reads'
import { day, summarize } from './overviewData'
import { activeSalon, management } from '@/lib/supabase/management'
import DashboardView from './DashboardView'
import LiveOverview from './LiveOverview'

export async function generateMetadata() {
  return { title: `Dashboard | ${(await activeSalon()).name}` }
}

export default async function DashboardPage({ searchParams }: {
  searchParams: Promise<{ weergave?: string }>
}) {
  const [salon, { weergave }] = await Promise.all([activeSalon(), searchParams])
  if (weergave === 'widgets') {
    return <div className="bg-[#111110] text-white"><DashboardView salonId={salon.id} /></div>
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
  return <LiveOverview accountName={(await management()).name} salonName={salon.name} key={salon.id} salonId={salon.id} initialData={initialData} initialDate={date.toISOString()} />
}
