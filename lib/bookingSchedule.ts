import { calendarDate, clock, dayKey, salonDay, salonMinute } from '@/app/admin/agenda/agendaDate'
import { closedPeriods, minutes, type Closure, type OpeningDay, type SalonRules } from './salonSettings'
import { createAdminClient } from './supabase/admin'
import { publicBookingAccess } from './publicBookingAccess'
import { readExternalBusy } from './calendar/busy'

import type { BookingChoice } from '@/services/contracts'
export type { BookingChoice } from '@/services/contracts'
export type AvailableSlot = { time: string; booking_time: string }

const minute = 60_000
const day = 1440 * minute

export function isClosed(closures: Closure[], date: string, start: number, end: number) {
  return closedPeriods(closures, date).some(period => period.start < end && period.end > start)
}

// The salon uses Europe/Amsterdam. Verify the local clock before offering a slot
// so the missing hour at the start of daylight saving cannot be booked.
function salonInstant(date: string, start: number) {
  for (const offset of ['+01:00', '+02:00']) {
    const instant = new Date(`${date}T${clock(start)}:00${offset}`)
    if (salonMinute(instant) === start) return instant
  }
}

export function validChoice(choice: BookingChoice, manual = false) {
  const isId = (id: string) => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
  if (!choice || !isId(choice.salon_id) || !isId(choice.employee_id) ||
      !Array.isArray(choice.service_ids) || !choice.service_ids.length || choice.service_ids.length > 100 ||
      !choice.service_ids.every(isId) || new Set(choice.service_ids).size !== choice.service_ids.length ||
      typeof choice.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(choice.date)) return false
  const date = calendarDate(choice.date)
  return Number.isFinite(date.getTime()) && dayKey(date) === choice.date &&
    choice.date >= salonDay(new Date()) && (manual || choice.date <= salonDay(new Date(Date.now() + 14 * day)))
}

export type ScheduleEmployee = { start_time: string | null; end_time: string | null; working_days: number[] | null; slot_duration: number | null }
export type ScheduleSettings = { opening_hours: OpeningDay[]; rules: SalonRules; closures: Closure[] }
export type BusySlot = { booking_time: string; total_duration: number | null; ends_at?: string }

export async function readSchedule({ salon_id, employee_id, service_ids, date }: BookingChoice, manual = false, excludedBooking?: string) {
  const db = createAdminClient()
  const midnight = calendarDate(date)
  let staffQuery = db.from('employees').select('name,start_time,end_time,working_days,slot_duration')
    .eq('salon_id', salon_id).eq('id', employee_id).eq('is_active', true)
  if (!manual) staffQuery = staffQuery.eq('shown_on_page', true)
  let busyQuery = db.from('bookings').select('booking_time,total_duration')
    .eq('salon_id', salon_id).eq('employee_id', employee_id).in('status', ['confirmed', 'completed'])
    .gte('booking_time', new Date(midnight.getTime() - 2 * day).toISOString())
    .lt('booking_time', new Date(midnight.getTime() + 2 * day).toISOString())
  if (excludedBooking) busyQuery = busyQuery.neq('id', excludedBooking)
  const [shop, staff, treatments, settings, busy, allowed, external] = await Promise.all([
    db.from('salons').select('name').eq('id', salon_id).maybeSingle(),
    staffQuery.maybeSingle(),
    db.from('services').select('id,name,price,duration,employee_ids')
      .eq('salon_id', salon_id).eq('active', true).in('id', service_ids),
    db.from('salon_preferences').select('opening_hours,rules,closures,address').eq('salon_id', salon_id).maybeSingle(),
    busyQuery,
    manual ? { bookable: true } : publicBookingAccess(db, salon_id),
    readExternalBusy(db, salon_id, new Date(midnight.getTime() - day).toISOString(), new Date(midnight.getTime() + 2 * day).toISOString(), employee_id),
  ])
  if (shop.error || staff.error || treatments.error || settings.error || busy.error) {
    throw new Error('Beschikbaarheid kon niet worden opgehaald.')
  }
  const employee = staff.data
  const services = treatments.data
  if (!allowed.bookable || !shop.data || !settings.data || !employee || services.length !== service_ids.length ||
    services.some(service => service.employee_ids?.length && !service.employee_ids.includes(employee_id))) {
    return null
  }

  const totalDuration = services.reduce((total, service) => total + Number(service.duration), 0)
  const totalCents = services.reduce((total, service) => total + Math.round(service.price * 100), 0)
  if (!Number.isInteger(totalDuration) || totalDuration < 1 || !Number.isFinite(totalCents)) return null

  return {
    slots: availableSlotsFor(date, employee, settings.data, [...busy.data, ...external.map(block => ({
      booking_time: block.starts_at, total_duration: null, ends_at: block.ends_at,
    }))], totalDuration, manual),
    shop: { name: shop.data.name, address: settings.data.address }, employeeName: employee.name,
    serviceNames: service_ids.map(id => services.find(service => service.id === id)?.name).join(' + '),
    totalDuration, totalPrice: totalCents / 100,
  }
}

export function availableSlotsFor(date: string, employee: ScheduleEmployee, settings: ScheduleSettings,
  busy: BusySlot[], totalDuration: number, manual = false) {
  if (!employee.start_time || !employee.end_time || !employee.working_days?.length) return []
  const midnight = calendarDate(date)
  const weekday = midnight.getUTCDay()
  const { opening_hours: hours, rules, closures } = settings
  const blocked = closedPeriods(closures, date)
  const opening = hours[(weekday + 6) % 7]
  const interval = manual ? 15 : Math.max(1, Number(employee.slot_duration ?? 15))
  const earliest = Date.now() + (manual ? 0 : rules.lead) * minute
  const occupied = busy.map(booking => {
    const start = Date.parse(booking.booking_time)
    return { start, end: booking.ends_at ? Date.parse(booking.ends_at) : start + (booking.total_duration || 30) * minute }
  })
  const slots: AvailableSlot[] = []
  if (opening?.open && employee.working_days.includes(weekday)) {
    for (const period of opening.slots) {
      const start = Math.max(minutes(period.start), minutes(employee.start_time))
      const end = Math.min(minutes(period.end), minutes(employee.end_time))
      for (let at = manual ? Math.ceil(start / interval) * interval : start; at + totalDuration <= end; at += interval) {
        if (blocked.some(item => item.start < at + totalDuration && item.end > at)) continue
        const instant = salonInstant(date, at)
        if (!instant || instant.getTime() < earliest) continue
        const finish = instant.getTime() + totalDuration * minute
        if (salonMinute(new Date(finish)) !== at + totalDuration) continue
        if (occupied.some(item => item.start < finish && item.end > instant.getTime())) continue
        slots.push({ time: clock(at), booking_time: instant.toISOString() })
      }
    }
  }
  return slots
}
