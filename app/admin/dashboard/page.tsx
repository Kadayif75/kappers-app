import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { hasSubscriptionAccess } from '@/lib/subscription'
import { countWaitingCustomers } from '@/lib/supabase/workspaceReads'
import { readBookings, readTeam } from '@/lib/supabase/reads'
import { day, summarize } from './overviewData'
import { management } from '@/lib/supabase/management'
import DashboardView from './DashboardView'
import LiveOverview from './LiveOverview'
import SetupOptions from '../SetupOptions'
import { demoHome } from '../adminRoutes'
import BookingChecklist from './BookingChecklist'

export async function generateMetadata() {
  const { salon } = await management()
  return { title: `Dashboard | ${salon?.name ?? 'BARBR'}` }
}

export default async function DashboardPage({ searchParams }: {
  searchParams: Promise<{ weergave?: string; eigen?: string }>
}) {
  const [{ salon, name, billing }, { weergave, eigen }] = await Promise.all([management(), searchParams])
  if (!hasSubscriptionAccess(billing) && (!salon || eigen !== '1')) redirect(demoHome)
  if (!salon) return <SetupOptions />
  if (weergave === 'widgets') {
    return <div className="bg-[var(--bg)] text-[var(--text)]"><DashboardView salonId={salon.id} /></div>
  }
  const db = await createClient()
  const date = new Date()
  const initialData = await Promise.all([
    readBookings(db, { salonId: salon.id }),
    readTeam(db, salon.id, false),
    countWaitingCustomers(db, salon.id, day.format(date)),
  ]).then(([bookings, team, waiting]) => summarize(bookings, team.employees, date, waiting))
    .catch(() => null)
  return <LiveOverview accountName={name} salonName={salon.name} key={salon.id} salonId={salon.id} initialData={initialData} initialDate={date.toISOString()}
    checklist={<Suspense key={salon.id}><BookingChecklist /></Suspense>} />
}
