import { createHash } from 'node:crypto'
import { calendarDocument } from '@/lib/calendar/ical'
import { calendarHeaders, calendarResponse } from '@/lib/calendar/links'
import { asIso, dayMs } from '@/lib/calendar/time'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(_request: Request, { params }: RouteContext<'/api/calendar/staff/[token]'>) {
  const { token } = await params
  const key = /^([0-9a-f]{64})\.ics$/.exec(token)?.[1]
  const missing = () => new Response(null, { status: 404, headers: calendarHeaders })
  if (!key) return missing()
  try {
    const db = createAdminClient()
    const { data } = await db.from('barbr_staff_calendar_links').select('employee_id,employees!inner(is_active,salons!inner(platform_archived_at))')
      .eq('token_hash', createHash('sha256').update(key).digest('hex')).eq('employees.is_active', true)
      .is('employees.salons.platform_archived_at', null).maybeSingle().throwOnError()
    if (!data) return missing()
    const now = Date.now()
    const entries = []
    const pageSize = 500
    for (let offset = 0; ; offset += pageSize) {
      const { data: bookings } = await db.from('bookings').select('id,booking_time,total_duration,created_at')
        .eq('employee_id', data.employee_id).in('status', ['confirmed', 'completed'])
        .gte('booking_time', asIso(now - 7 * dayMs)).lt('booking_time', asIso(now + 366 * dayMs))
        .order('booking_time').order('id').range(offset, offset + pageSize - 1).throwOnError()
      entries.push(...bookings.map(row => ({ id: 'staff-appointment-' + row.id, title: 'BARBR · Bezet',
        start: row.booking_time, end: asIso(Date.parse(row.booking_time) + (row.total_duration || 30) * 60000), updated: row.created_at })))
      if (bookings.length < pageSize) break
    }
    return calendarResponse(calendarDocument('BARBR · Werkagenda', entries), 'barbr-agenda.ics')
  } catch {
    return new Response(null, { status: 503, headers: calendarHeaders })
  }
}
