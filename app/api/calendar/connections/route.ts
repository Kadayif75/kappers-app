import { createHash, randomBytes } from 'node:crypto'
import { readApiJson } from '@/lib/apiRequestPolicy'
import { calendarAccess } from '@/lib/calendar/access'
import { externalCalendarUrl } from '@/lib/calendar/externalUrl'
import { fetchExternalBlocks, syncExternalCalendars } from '@/lib/calendar/externalSync'
import { isId } from '@/lib/inputValidation'
import { createAdminClient } from '@/lib/supabase/admin'

export const maxDuration = 30
const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } })

export async function GET(request: Request) {
  const access = await calendarAccess(new URL(request.url).searchParams.get('salon'))
  if (access instanceof Response) return access
  const db = createAdminClient()
  try {
    const { data: employees } = await db.from('employees')
      .select('id,name,is_active,barbr_staff_calendar_links(employee_id),barbr_external_calendars(feed_url,synced_at,failed_at)')
      .eq('salon_id', access.salonId).order('name')
      .returns<{
        id: string; name: string; is_active: boolean; barbr_staff_calendar_links: { employee_id: string } | null
        barbr_external_calendars: { feed_url: string; synced_at: string | null; failed_at: string | null } | null
      }[]>().throwOnError()
    return reply({ employees: employees.map(employee => ({
      id: employee.id, name: employee.name, active: employee.is_active, shared: Boolean(employee.barbr_staff_calendar_links),
      external: employee.barbr_external_calendars && {
        host: new URL(employee.barbr_external_calendars.feed_url).hostname,
        syncedAt: employee.barbr_external_calendars.synced_at, failedAt: employee.barbr_external_calendars.failed_at,
      },
    })) })
  } catch {
    return reply({ error: 'Agenda-instellingen konden niet worden geladen.' }, 503)
  }
}

export async function POST(request: Request) {
  const body = await readApiJson(request)
  const access = await calendarAccess(body?.salonId)
  if (access instanceof Response) return access
  const id = body?.employeeId
  const action = body?.action
  if (!isId(id) || !['issue', 'revoke', 'connect', 'disconnect', 'refresh'].includes(action)) return reply({ error: 'Ongeldige agendakeuze.' }, 400)
  const db = createAdminClient()
  try {
    const { data: employee } = await db.from('employees').select('id,is_active').eq('id', id).eq('salon_id', access.salonId).maybeSingle().throwOnError()
    if (!employee) return reply({ error: 'Medewerker niet gevonden bij deze vestiging.' }, 404)
    if (!employee.is_active && (action === 'issue' || action === 'connect' || action === 'refresh')) {
      return reply({ error: 'Activeer deze medewerker eerst.' }, 409)
    }
    if (action === 'issue') {
      const token = randomBytes(32).toString('hex')
      await db.from('barbr_staff_calendar_links').upsert({
        employee_id: id, token_hash: createHash('sha256').update(token).digest('hex'), created_at: new Date().toISOString(),
      }).throwOnError()
      const origin = process.env.NEXT_PUBLIC_BASE_URL || new URL(request.url).origin
      return reply({ url: new URL('/api/calendar/staff/' + token + '.ics', origin).href })
    }
    if (action === 'revoke') {
      await db.from('barbr_staff_calendar_links').delete().eq('employee_id', id).throwOnError()
      return reply({ success: true })
    }
    if (action === 'refresh') {
      const result = await syncExternalCalendars(id)
      if (!result.claimed) return reply({ error: 'De agenda is net vernieuwd, wordt al vernieuwd of is nog niet gekoppeld.' }, 409)
      return result.synced ? reply({ success: true }) : reply({ error: 'Vernieuwen mislukt. De laatst geladen tijden blijven staan.' }, 502)
    }
    const url = action === 'connect' ? externalCalendarUrl(body?.url) : null
    if (action === 'connect' && !url) return reply({ error: 'Gebruik een iCal-link van Google Agenda, Apple Agenda of Outlook.' }, 400)
    if (url) {
      const { data } = await db.rpc('barbr_take_request', {
        p_bucket: createHash('sha256').update('calendar-connect:' + access.userId).digest('hex'), p_limit: 12, p_window: 600,
      }).throwOnError()
      if (data !== true) return reply({ error: 'Te veel agenda-aanvragen. Probeer het over enkele minuten opnieuw.' }, 429)
    }
    const blocks = url ? await fetchExternalBlocks(url).catch(() => null) : null
    if (url && !blocks) return reply({ error: 'De iCal-link kon niet worden gelezen. Controleer of het abonnement toegankelijk is en het bestand geldig is.' }, 422)
    const { data } = await db.rpc('barbr_connect_external_calendar', {
      p_employee: id, p_salon: access.salonId, p_owner: access.userId, p_url: url, p_blocks: blocks,
    }).throwOnError()
    return data === true ? reply({ success: true }) : reply({ error: 'Agenda-instellingen zijn gewijzigd. Probeer het opnieuw.' }, 409)
  } catch {
    return reply({ error: 'De agenda-instellingen konden niet worden opgeslagen.' }, 503)
  }
}
