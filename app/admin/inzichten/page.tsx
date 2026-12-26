import { activeSalon, management } from '@/lib/supabase/management'
import { hasPlanAccess } from '@/lib/subscription'
import { readBookings } from '@/lib/supabase/reads'
import { createClient } from '@/lib/supabase/server'
import { normalizeBookings } from './report'
import { salonDay } from '../agenda/agendaDate'
import LiveInsights from './LiveInsights'

export const metadata = { title: 'Inzichten | BARBR' }

export default async function InsightsPage() {
  const [salon, { billing, ownedSalonIds }, db] = await Promise.all([activeSalon(), management(), createClient()])
  const ownsSalon = ownedSalonIds.includes(salon.id)
  const initialBookings = await readBookings(db, { salonId: salon.id }).then(normalizeBookings).catch(() => null)
  return <LiveInsights key={salon.id} today={salonDay(new Date())} initialBookings={initialBookings}
    canExportBarbers={ownsSalon && hasPlanAccess(billing, 'professional')}
    canExportLocations={ownsSalon && hasPlanAccess(billing, 'business')} />
}
