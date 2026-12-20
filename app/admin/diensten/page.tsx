import { readCatalog } from '@/lib/supabase/reads'
import { createClient } from '@/lib/supabase/server'
import { activeSalon } from '@/lib/supabase/management'
import { DienstenView } from './DienstenView'

export async function generateMetadata() {
  return { title: `Behandelingen | ${(await activeSalon()).name}` }
}

export default async function DienstenPage() {
  const [salon, db] = await Promise.all([activeSalon(), createClient()])
  const initialCatalog = await readCatalog(db, salon.id).catch(() => null)
  return <DienstenView key={salon.id} salonId={salon.id} initialCatalog={initialCatalog} />
}
