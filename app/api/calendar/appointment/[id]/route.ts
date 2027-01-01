import { calendarDocument } from '@/lib/calendar/ical'
import { calendarHeaders, calendarResponse, validCalendarToken } from '@/lib/calendar/links'
import { asIso } from '@/lib/calendar/time'
import { createAdminClient } from '@/lib/supabase/admin'
import { limitPublicRequest } from '@/lib/publicRequestLimit'

export async function GET(request: Request, { params }: RouteContext<'/api/calendar/appointment/[id]'>) {
  const { id } = await params
  const key = new URL(request.url).searchParams.get('key')
  const missing = () => new Response(null, { status: 404, headers: calendarHeaders })
  if (!/^[1-9]\d{0,18}$/.test(id) || (id.length === 19 && id > '9223372036854775807') || !key || !/^[0-9a-f]{64}$/.test(key)) return missing()
  try {
    const limited = await limitPublicRequest(request, 'calendar-download', 40, 600)
    if (limited) return limited
    const db = createAdminClient()
    const { data } = await db.from('bookings').select('salon_id,booking_time,total_duration,status,cancellation_hash,salons(name)')
      .eq('id', id).eq('status', 'confirmed').maybeSingle<{
        salon_id: string; booking_time: string; total_duration: number | null; cancellation_hash: string | null; salons: { name: string } | null
      }>().throwOnError()
    if (!data?.cancellation_hash || !data.salons || !validCalendarToken(key, id, data.cancellation_hash)) return missing()
    const { data: preferences } = await db.from('salon_preferences').select('address').eq('salon_id', data.salon_id).maybeSingle()
    return calendarResponse(calendarDocument('BARBR', [{
      id: 'appointment-' + id, title: data.salons.name, start: data.booking_time,
      end: asIso(Date.parse(data.booking_time) + (data.total_duration || 30) * 60000), location: preferences?.address,
    }]), 'barbr-afspraak.ics')
  } catch {
    return new Response(null, { status: 503, headers: calendarHeaders })
  }
}
