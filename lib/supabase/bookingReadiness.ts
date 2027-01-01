import 'server-only'
import { offsetDays, salonDay } from '@/app/admin/agenda/agendaDate'
import { availableSlotsFor, type BusySlot, type ScheduleEmployee, type ScheduleSettings } from '@/lib/bookingSchedule'
import type { createAdminClient } from '@/lib/supabase/admin'
import { readExternalBusy } from '@/lib/calendar/busy'

export type BookingEmployee = ScheduleEmployee & { id: string; name: string; is_active: boolean; shown_on_page: boolean }
export type BookingService = { id: string; name: string; active: boolean; duration: number; price: number; employee_ids: string[] | null }

export async function readBookingReadiness(db: ReturnType<typeof createAdminClient>, salonId: string, checkAvailability: boolean) {
  const today = salonDay(new Date())
  const [settings, staff, services, allowed, busy, external] = await Promise.all([
    db.from('salon_preferences').select('opening_hours,rules,closures').eq('salon_id', salonId).maybeSingle<ScheduleSettings>().throwOnError(),
    db.from('employees').select('id,name,is_active,shown_on_page,start_time,end_time,working_days,slot_duration')
      .eq('salon_id', salonId).order('name').limit(200).returns<BookingEmployee[]>().throwOnError(),
    db.from('services').select('id,name,active,duration,price,employee_ids').eq('salon_id', salonId)
      .order('name').limit(200).returns<BookingService[]>().throwOnError(),
    db.rpc('kapper_booking_allowed', { p_salon: salonId }).throwOnError(),
    checkAvailability ? db.from('bookings').select('employee_id,booking_time,total_duration')
      .eq('salon_id', salonId).in('status', ['confirmed', 'completed'])
      .gte('booking_time', offsetDays(today, -2) + 'T00:00:00Z').lt('booking_time', offsetDays(today, 15) + 'T00:00:00Z')
      .order('booking_time').limit(1000).returns<(BusySlot & { employee_id: string })[]>() : null,
    checkAvailability ? readExternalBusy(db, salonId, offsetDays(today, -2) + 'T00:00:00Z', offsetDays(today, 15) + 'T00:00:00Z') : [],
  ])
  const visible = staff.data.filter(employee => employee.is_active && employee.shown_on_page)
  const active = services.data.filter(service => service.active && service.duration > 0)
  const assignments = visible.flatMap(employee => {
    const compatible = active.filter(service => !service.employee_ids?.length || service.employee_ids.includes(employee.id))
    const shortest = compatible.reduce<BookingService | undefined>((best, service) =>
      !best || service.duration < best.duration ? service : best, undefined)
    return shortest ? [{ employee, service: shortest }] : []
  })

  let first: { instant: string; employee: string; service: string } | null = null
  const availabilityChecked = Boolean(allowed.data === true && assignments.length && settings.data && busy?.data &&
    busy.data.length < 1000 && staff.data.length < 200 && services.data.length < 200)
  if (availabilityChecked && settings.data && busy?.data) {
    const byEmployee = new Map<string, BusySlot[]>()
    for (const slot of [...busy.data, ...external.map(block => ({
      employee_id: block.employee_id, booking_time: block.starts_at, total_duration: null, ends_at: block.ends_at,
    }))]) {
      const slots = byEmployee.get(slot.employee_id) ?? []
      slots.push(slot)
      byEmployee.set(slot.employee_id, slots)
    }
    for (let offset = 0; offset < 14 && !first; offset++) {
      const date = offsetDays(today, offset)
      for (const { employee, service } of assignments) {
        const slot = availableSlotsFor(date, employee, settings.data, byEmployee.get(employee.id) ?? [], service.duration)[0]
        if (slot && (!first || slot.booking_time < first.instant)) {
          first = { instant: slot.booking_time, employee: employee.name, service: service.name }
        }
      }
    }
  }
  return {
    settings: settings.data, staff: staff.data, services: services.data,
    bookable: allowed.data === true, publicTeam: visible.length, linkedEmployees: assignments.length,
    activeServices: active.length, availabilityChecked, first,
  }
}
