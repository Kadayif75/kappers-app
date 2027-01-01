import 'server-only'
import { boundedBody } from './boundedBody'
import { calendarEvents } from './icalInput'
import { externalCalendarUrl } from './externalUrl'
import { dayMs, salonTimeZone } from './time'
import { createAdminClient } from '@/lib/supabase/admin'

type Period = { starts_at: string; ends_at: string }
type Claim = { employee_id: string; revision: string; feed_url: string }

export async function fetchExternalBlocks(feed: string): Promise<Period[]> {
  const url = externalCalendarUrl(feed)
  if (!url) throw new Error('Gebruik een iCal-link van Google Agenda, Apple Agenda of Outlook.')
  const response = await fetch(url, {
    redirect: 'error', signal: AbortSignal.timeout(7000), cache: 'no-store',
    headers: { Accept: 'text/calendar, text/plain;q=0.8, application/octet-stream;q=0.5' },
  })
  if (!response.ok) throw new Error('De agenda is niet bereikbaar.')
  const body = await boundedBody(response, 2 * 1024 * 1024)
  const from = new Date(Date.now() - 2 * dayMs)
  const until = new Date(Date.now() + 366 * dayMs)
  const { events, omitted } = calendarEvents(body, from, until, salonTimeZone, 4000)
  if (omitted) throw new Error('Een afspraak in de gekoppelde agenda heeft geen geldige eindtijd.')
  // Collapse overlapping periods and discard titles, descriptions, attendees and provider IDs.
  const periods: Period[] = []
  for (const event of events.sort((a, b) => Date.parse(a.start) - Date.parse(b.start))) {
    const prev = periods.at(-1)
    if (prev && Date.parse(event.start) <= Date.parse(prev.ends_at)) {
      if (Date.parse(event.end) > Date.parse(prev.ends_at)) prev.ends_at = event.end
    } else periods.push({ starts_at: event.start, ends_at: event.end })
  }
  return periods
}

export async function syncExternalCalendars(employeeId?: string) {
  const db = createAdminClient()
  const { data } = await db.rpc('barbr_claim_external_calendars', { p_employee: employeeId ?? null }).throwOnError()
  const claims: Claim[] = Array.isArray(data) ? data : []
  const result = await Promise.allSettled(claims.map(async claim => {
    const blocks = await fetchExternalBlocks(claim.feed_url).catch(() => null)
    const { data } = await db.rpc('barbr_save_external_blocks', {
      p_employee: claim.employee_id, p_revision: claim.revision, p_blocks: blocks,
    }).throwOnError()
    return data === true
  }))
  const synced = result.filter(row => row.status === 'fulfilled' && row.value).length
  return { synced, failed: result.length - synced, claimed: result.length }
}
