import { activeSalon } from '@/lib/supabase/management'
import { createClient } from '@/lib/supabase/server'
import { readBookings } from '@/lib/supabase/reads'
import Customers from './Customers'
import { customerDirectory } from './customerDirectory'

export default async function ClientsPage() {
  const salon = await activeSalon()
  const bookings = await readBookings(await createClient(), { salonId: salon.id })
  return <Customers customers={customerDirectory(bookings)} />
}
