import 'server-only'
import type { Employee } from '@/app/admin/medewerkers/teamTypes'
import { employeePhotoUrl } from '@/lib/employeePhoto'
import type { createClient } from './server'

type Client = Awaited<ReturnType<typeof createClient>>

export const bookingFields = 'id,salon_id,employee_id,booking_time,status,customer_name,customer_email,customer_locale,notes,service_names,service_ids,total_price,total_duration,tip,employees(name)'
const employeeFields = 'id, salon_id, name, specialty, is_active, start_time, end_time, slot_duration, working_days, created_at'
export const profileFields = `${employeeFields}, email, phone, experience, photo_version, shown_on_page`
export const invitationFields = 'id, name, email, status, salon_id'
export const serviceFields = 'id, salon_id, name, price, duration, description, active, reminder_days, employee_ids'

type EmployeeRow = Omit<Employee, 'photo'> & { photo_version?: string | null }

export function teamEmployee({ photo_version, ...employee }: EmployeeRow): Employee {
  return { ...employee, photo: employeePhotoUrl(employee.id, photo_version, true) }
}

export async function readBookings(db: Client, { salonId, salonIds, employeeId, range }: {
  salonId?: string | null
  salonIds?: string[]
  employeeId?: string | null
  range?: { from: string; until: string }
}) {
  if (salonIds?.length === 0) return []
  const bookings = []
  const pageSize = 500
  // Totals use every matching row, including cancellations.
  for (let from = 0; ; from += pageSize) {
    let query = db.from('bookings').select(bookingFields).order('booking_time').order('id')
    if (salonId) query = query.eq('salon_id', salonId)
    if (salonIds) query = query.in('salon_id', salonIds)
    if (employeeId) query = query.eq('employee_id', employeeId)
    if (range) query = query.gte('booking_time', range.from).lt('booking_time', range.until)
    const { data } = await query.range(from, from + pageSize - 1).throwOnError()
    bookings.push(...data.map(row => ({
      ...row,
      id: String(row.id),
      employees: Array.isArray(row.employees) ? row.employees[0] ?? null : row.employees,
    })))
    if (data.length < pageSize) return bookings
  }
}

export async function readTeam(db: Client, salonId: string, fullProfile: boolean) {
  const [employees, invitations] = await Promise.all([
    db.from('employees').select<string, EmployeeRow>(fullProfile ? profileFields : employeeFields)
      .eq('salon_id', salonId).order('created_at').throwOnError(),
    fullProfile
      ? db.from('salon_invitations').select(invitationFields)
        .eq('salon_id', salonId).eq('status', 'pending').order('created_at').throwOnError()
      : null,
  ])
  return { employees: fullProfile ? employees.data.map(teamEmployee) : employees.data, invitations: invitations?.data ?? [] }
}

export async function readCatalog(db: Client, salonId: string) {
  const [services, employees] = await Promise.all([
    db.from('services').select(serviceFields).eq('salon_id', salonId).order('created_at').throwOnError(),
    db.from('employees').select('id, name').eq('salon_id', salonId).order('name').throwOnError(),
  ])
  return { services: services.data, employees: employees.data }
}
