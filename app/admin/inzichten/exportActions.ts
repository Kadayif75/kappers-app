'use server'

import { hasPlanAccess } from '@/lib/subscription'
import { management } from '@/lib/supabase/management'
import { readBookings } from '@/lib/supabase/reads'
import { createClient } from '@/lib/supabase/server'
import { calendarDate, dayKey, offsetDays, salonDay } from '../agenda/agendaDate'
import { normalizeBookings, summarizeReport } from './report'

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[2-9][0-9]{3}-\d{2}-\d{2}$/.test(value)) return false
  const date = calendarDate(value)
  return Number.isFinite(date.getTime()) && dayKey(date) === value
}

export async function exportLocationTotals(from: string, to: string) {
  if (!validDate(from) || !validDate(to) || from > to || to > salonDay(new Date())) {
    return { error: 'Kies een geldige rapportageperiode.' }
  }
  const { billing, salons, ownedSalonIds } = await management()
  const owned = salons.filter(salon => ownedSalonIds.includes(salon.id))
  if (!hasPlanAccess(billing, 'business') || !owned.length) {
    return { error: 'Vestigingen vergelijken is beschikbaar met Business.' }
  }

  try {
    const db = await createClient()
    const range = { from: calendarDate(offsetDays(from, -1)).toISOString(), until: calendarDate(offsetDays(to, 1)).toISOString() }
    const bookings = await readBookings(db, { salonIds: owned.map(salon => salon.id), range })
    const bySalon = new Map<string, typeof bookings>()
    for (const booking of bookings) {
      const location = bySalon.get(booking.salon_id)
      if (location) location.push(booking)
      else bySalon.set(booking.salon_id, [booking])
    }
    const rows = owned.map(salon => {
      const { count, revenue } = summarizeReport(normalizeBookings(bySalon.get(salon.id) ?? []), { from, to })
      return { name: salon.name, count, revenue }
    })
    return { rows }
  } catch {
    return { error: 'De vestigingsgegevens konden niet worden opgehaald.' }
  }
}
