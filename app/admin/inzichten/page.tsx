import { activeSalon } from '@/lib/supabase/management'
import { readBookings } from '@/lib/supabase/reads'
import { createClient } from '@/lib/supabase/server'
import { normalizeBookings } from './report'
import { salonDay } from '../agenda/agendaDate'
import LiveInsights from './LiveInsights'

export const metadata = { title: 'Inzichten | BARBR' }

export default async function InsightsPage() {
  const [salon, db] = await Promise.all([activeSalon(), createClient()])
  const initialBookings = await readBookings(db, { salonId: salon.id }).then(normalizeBookings).catch(() => null)
  return <LiveInsights key={salon.id} today={salonDay(new Date())} initialBookings={initialBookings} />
}
