import { management } from '@/lib/supabase/management'
import { createClient } from '@/lib/supabase/server'
import Locations from './Locations'

export const metadata = { title: 'Locaties | BARBR' }

export default async function LocationsPage() {
  const [{ salon, salons, ownedSalonIds }, db] = await Promise.all([management(), createClient()])
  const { data, error } = await db.from('kapper_salon_settings').select('salon_id,address')
  if (error) throw new Error('De adressen konden niet worden geladen.')
  const addresses = new Map(data.map(row => [row.salon_id, row.address]))
  return <Locations active={salon?.id} locations={salons.map(item => ({
    ...item, address: addresses.get(item.id), canRename: ownedSalonIds.includes(item.id),
  }))} />
}
