import { createClient } from '@/lib/supabase/server'
import { readBookings, readTeam } from '@/lib/supabase/reads'
import { activeSalon } from '@/lib/supabase/management'
import AgendaView from './AgendaView'
import { agendaWeekRange, salonDay, startOfAgendaWeek } from './agendaDate'

export async function generateMetadata() {
  return { title: `Agenda | ${(await activeSalon()).name}` }
}

export default async function AgendaPage({ searchParams }: { searchParams: Promise<{date?: string}> }) {
  const [salon, db] = await Promise.all([activeSalon(), createClient()])
  const { date } = await searchParams
  const today = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) ? date : salonDay(new Date())
  const range = agendaWeekRange(startOfAgendaWeek(today))
  const [preferences, bookings, team] = await Promise.all([
    db.from('salon_preferences').select('opening_hours,closures').eq('salon_id', salon.id).single(),
    readBookings(db, { salonId: salon.id, range }).catch(() => null),
    readTeam(db, salon.id, false).catch(() => null),
  ])
  if (preferences.error) throw new Error('Openingstijden konden niet worden geladen.')
  return <AgendaView key={salon.id + today} salonId={salon.id} initialDay={today}
    initialBookings={bookings} initialEmployees={team?.employees ?? null}
    openingHours={preferences.data.opening_hours} closures={preferences.data.closures} />
}
