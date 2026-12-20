import { readBookings, readTeam } from '@/lib/supabase/reads'
import { createClient } from '@/lib/supabase/server'
import { activeSalon } from '@/lib/supabase/management'
import TeamView from './TeamView'

export async function generateMetadata() {
  return { title: `Team | ${(await activeSalon()).name}` }
}

export default async function MedewerkersPage() {
  const [salon, db] = await Promise.all([activeSalon(), createClient()])
  const [initialTeam, initialBookings] = await Promise.all([
    readTeam(db, salon.id, true).catch(() => null),
    readBookings(db, { salonId: salon.id }).catch(() => null),
  ])
  return <TeamView key={salon.id} salonId={salon.id} initialTeam={initialTeam} initialBookings={initialBookings} />
}
