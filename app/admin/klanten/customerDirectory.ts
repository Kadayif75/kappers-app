export function customerDirectory(bookings: {
  id: string; customer_email?: string | null; customer_name: string; booking_time: string; service_names?: string | null
}[]) {
  const customers = new Map<string, { name: string; email: string; visits: string[] }>()
  for (const booking of bookings) {
    const email = booking.customer_email?.trim() ?? ''
    const key = email.toLowerCase() || booking.id
    const customer = customers.get(key) ?? { name: booking.customer_name, email, visits: [] }
    const date = new Date(booking.booking_time).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam', dateStyle: 'medium', timeStyle: 'short' })
    customer.visits.push(date + ' · ' + booking.service_names)
    customers.set(key, customer)
  }
  return Array.from(customers.values())
}
