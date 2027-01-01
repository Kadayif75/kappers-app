import { agendaWeekRange, isAgendaWeek } from '@/app/admin/agenda/agendaDate'
import { calendarAccess } from '@/lib/calendar/access'
import { readExternalBusy } from '@/lib/calendar/busy'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const week = searchParams.get('week')
  if (!week || !isAgendaWeek(week)) return Response.json({ error: 'Ongeldige agendaweek.' }, { status: 400 })
  const access = await calendarAccess(searchParams.get('salon'), false)
  if (access instanceof Response) return access
  try {
    const { from, until } = agendaWeekRange(week)
    const blocks = await readExternalBusy(createAdminClient(), access.salonId, from, until)
    return Response.json({ blocks }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch {
    return Response.json({ error: 'Externe bezette tijden konden niet worden geladen.' }, { status: 503 })
  }
}
