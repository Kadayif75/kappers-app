import { clock, calendarDate, dayKey, salonDay, salonMinute } from '../agenda/agendaDate'

export type Period = { from: string; to: string }
export type Preset = 'today' | 'week' | 'thirty' | 'month' | 'previous'
export type Ranking = { name: string; count: number; revenue: number }
export type InsightBooking = {
  day: string
  hour: number
  status: string
  customer: string
  barberId: string
  barber: string
  service: string
  revenue: number
  tip?: number
}

export type BookingSource = {
  booking_time: string
  status?: string
  customer_email?: string | null
  customer_name?: string | null
  employee_id?: string | null
  employees?: { name?: string } | null
  service_names?: string | null
  tip?: number | string | null
  total_price?: number | string | null
}

const dayMs = 86_400_000
export const reportDate = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export function offsetDay(day: string, offset: number) {
  return dayKey(new Date(calendarDate(day).getTime() + offset * dayMs))
}

export function presetPeriod(preset: Preset, today: string): Period {
  switch (preset) {
    case 'today': return { from: today, to: today }
    case 'week': return { from: offsetDay(today, -6), to: today }
    case 'thirty': return { from: offsetDay(today, -29), to: today }
    case 'month': return { from: `${today.slice(0, 7)}-01`, to: today }
    case 'previous': {
      const last = offsetDay(`${today.slice(0, 7)}-01`, -1)
      return { from: `${last.slice(0, 7)}-01`, to: last }
    }
  }
}

export function normalizeBookings(bookings: BookingSource[]): InsightBooking[] {
  return bookings.flatMap(booking => {
    const date = new Date(booking.booking_time)
    if (!booking.booking_time || !Number.isFinite(date.getTime())) return []
    const price = Number(booking.total_price)
    return [{
      day: salonDay(date),
      hour: Math.floor(salonMinute(date) / 60),
      status: booking.status ?? '',
      customer: (booking.customer_email?.trim() || booking.customer_name?.trim() || '').toLocaleLowerCase('nl-NL'),
      barberId: booking.employee_id || '',
      barber: booking.employees?.name?.trim() || 'Onbekende medewerker',
      service: booking.service_names?.trim() || 'Onbekende behandeling',
      tip: Math.round((Number(booking.tip) || 0) * 100),
      revenue: Number.isFinite(price) ? Math.round(price * 100) : 0,
    }]
  })
}

function incrementRanking(map: Map<string, Ranking>, key: string, name: string, revenue: number) {
  const entry = map.get(key) ?? { name, count: 0, revenue: 0 }
  entry.count++
  entry.revenue += revenue
  map.set(key, entry)
}

function ranked(map: Map<string, Ranking>) {
  return [...map.values()].sort((a, b) => b.count - a.count || b.revenue - a.revenue || a.name.localeCompare(b.name, 'nl-NL'))
}

export function summarizeReport(bookings: InsightBooking[], period: Period) {
  const from = calendarDate(period.from).getTime()
  const length = (calendarDate(period.to).getTime() - from) / dayMs + 1
  const step = length <= 14 ? 1 : Math.ceil(length / 12)
  const hours = [0, 9, 11, 13, 15, 17, 19, 24]
  const hourly = length === 1
  const size = hourly ? hours.length - 1 : Math.ceil(length / step)
  const buckets = Array.from({ length: size }, (_, index) => {
    const start = offsetDay(period.from, index * step)
    const end = offsetDay(period.from, Math.min(length, (index + 1) * step) - 1)
    const label = hourly ? clock(hours[index] * 60) : reportDate.format(calendarDate(start)).replace('.', '')
    const finish = hourly ? clock(hours[index + 1] * 60) : reportDate.format(calendarDate(end)).replace('.', '')
    return { label, detail: label === finish ? label : `${label} – ${finish}`, revenue: 0, bookings: 0 }
  })
  const heat = Array.from({ length: 24 }, () => Array<number>(7).fill(0))
  const customers = new Set<string>()
  const barbers = new Map<string, Ranking>()
  const treatments = new Map<string, Ranking>()
  let total = 0
  let count = 0
  let revenue = 0
  let tips = 0
  let noShows = 0
  let cancelled = 0

  for (const booking of bookings) {
    if (booking.day < period.from || booking.day > period.to) continue
    total++
    if (booking.status === 'cancelled' || booking.status === 'canceled') {
      cancelled++
      continue
    }
    const missed = booking.status === 'no_show'
    if (missed) noShows++
    const amount = missed ? 0 : booking.revenue
    const date = calendarDate(booking.day)
    const day = (date.getUTCDay() + 6) % 7
    const index = hourly
      ? hours.findIndex(limit => limit > booking.hour) - 1
      : Math.floor((date.getTime() - from) / dayMs / step)
    buckets[index].bookings++
    buckets[index].revenue += amount
    heat[booking.hour][day]++
    count++
    revenue += amount
    if (!missed) tips += booking.tip ?? 0
    if (booking.customer) customers.add(booking.customer)
    incrementRanking(barbers, booking.barberId || booking.barber, booking.barber, amount)
    incrementRanking(treatments, booking.service, booking.service, amount)
  }

  return {
    buckets: buckets.map(bucket => ({ ...bucket, revenue: bucket.revenue / 100 })), heat, count, revenue, customers: customers.size,
    tips,
    noShows: Math.round(noShows / (total || 1) * 100),
    cancelled: Math.round(cancelled / (total || 1) * 100),
    barbers: ranked(barbers),
    treatments: ranked(treatments),
  }
}
