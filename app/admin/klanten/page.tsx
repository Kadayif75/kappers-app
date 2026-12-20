import { activeSalon } from '@/lib/supabase/management'
import { createClient } from '@/lib/supabase/server'
import { readBookings } from '@/lib/supabase/reads'
import Customers from './Customers'

export default async function ClientsPage() {
  const salon = await activeSalon()
  const bookings = await readBookings(await createClient(), { salonId: salon.id })
  const customers = new Map<string, { name: string; email: string; visits: string[] }>()
  for (const booking of bookings) {
    const email = booking.customer_email?.trim() ?? ''
    const key = email.toLowerCase() || booking.id
    const customer = customers.get(key) ?? { name: booking.customer_name, email, visits: [] as string[] }
    const date = new Date(booking.booking_time).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam', dateStyle: 'medium', timeStyle: 'short' })
    customer.visits.push(date + ' · ' + booking.service_names)
    customers.set(key, customer)
  }
  return <Customers customers={Array.from(customers.values())} />
}
