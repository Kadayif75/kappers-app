import type { OverviewData } from './Overview'

type Booking = {
  id: string
  booking_time: string
  total_duration?: number | null
  customer_name: string
  service_names: string
  status: string
  tip: number | null
  total_price: number | string | null
  employee_id: string | null
}

type Employee = { id: string; name: string; specialty?: string }

const timeZone = 'Europe/Amsterdam'
export const day = new Intl.DateTimeFormat('sv-SE', { timeZone })
const time = new Intl.DateTimeFormat('nl-NL', { timeZone, hour: '2-digit', minute: '2-digit' })
const dateLabel = new Intl.DateTimeFormat('nl-NL', { timeZone, weekday: 'long', day: 'numeric', month: 'long' })

export function summarize(bookings: Booking[], employees: Employee[], now: Date, waitlist = 0): OverviewData {
  const todayKey = day.format(now)
  const staffById = new Map(employees.map(employee => [employee.id, employee.name]))
  const counts = new Map<string, number>()
  const todayCounts = new Map<string, number>()
  const todaysBookings = []

  for (const booking of bookings) {
    if (booking.status === 'cancelled' || !booking.booking_time) continue
    const isToday = day.format(new Date(booking.booking_time)) === todayKey
    const employee = booking.employee_id
    if (employee) {
      counts.set(employee, (counts.get(employee) ?? 0) + 1)
      if (isToday) todayCounts.set(employee, (todayCounts.get(employee) ?? 0) + 1)
    }
    if (isToday) todaysBookings.push(booking)
  }

  const rank = (totals: Map<string, number>) => employees
    .map(({ id, name, specialty }) => ({ id, name, specialty, count: totals.get(id) ?? 0 }))
    .filter(member => member.count > 0)
    .sort((a, b) => b.count - a.count)

  const date = dateLabel.format(now)
  return {
    date: date.charAt(0).toUpperCase() + date.slice(1),
    waitlist,
    tips: todaysBookings.reduce((sum, booking) => sum + (booking.status === 'no_show' ? 0 : Number(booking.tip) || 0), 0),
    revenue: todaysBookings.filter(booking => booking.status !== 'no_show').reduce((sum, booking) => sum + (Number(booking.total_price) || 0), 0),
    bookings: todaysBookings.length,
    appointments: todaysBookings.sort((a, b) => Date.parse(a.booking_time) - Date.parse(b.booking_time)).map(booking => ({
      id: booking.id,
      time: time.format(new Date(booking.booking_time)),
      name: booking.customer_name,
      service: booking.service_names,
      confirmed: booking.status === 'confirmed',
      start: Date.parse(booking.booking_time),
      barber: (booking.employee_id ? staffById.get(booking.employee_id) : undefined) ?? 'Onbekend',
      duration: booking.total_duration ?? 30,
      status: booking.status === 'completed' ? 'Afgerond' : booking.status === 'no_show' ? 'No-show' : 'Bevestigd',
    })),
    performance: rank(counts),
    today: rank(todayCounts),
  }
}
