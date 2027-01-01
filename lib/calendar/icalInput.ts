import 'server-only'
import ical, { type ParameterValue, type VEvent } from 'node-ical'
import { calendarInstant } from './time'

function value(input: ParameterValue | undefined) {
  return typeof input === 'string' ? input : input?.val ?? ''
}

export function calendarEvents(file: Buffer, from: Date, until: Date, zone: string, maximum: number) {
  let text = new TextDecoder('utf-8', { fatal: true }).decode(file)
  if (!/^BEGIN:VCALENDAR\s*$/m.test(text) || !/^END:VCALENDAR\s*$/m.test(text)) throw new Error('Dit is geen geldig iCal-bestand.')
  const eventCount = (text.match(/^BEGIN:VEVENT\s*$/gm) ?? []).length
  if (eventCount > 5000) throw new RangeError('Deze agenda bevat meer dan 5000 bronafspraken.')
  if ((text.match(/^RRULE[;:]/gim) ?? []).length > 250) throw new RangeError('Deze agenda bevat te veel herhalingen.')
  // Floating date-times belong to the source timezone, never the web server timezone.
  text = text.replace(/\r?\n[ \t]/g, '')
  text = text.replace(/^(DTSTART|DTEND|RECURRENCE-ID|EXDATE|RDATE):(\d{8}T\d{6}(?:,\d{8}T\d{6})*)\r?$/gm,
    (_line, field, dates) => field + ';TZID=' + zone + ':' + dates)
  const parsed = ical.sync.parseICS(text)
  const events = Object.values(parsed).filter((entry): entry is VEvent => entry?.type === 'VEVENT')
  const result: { id: string; title: string; description: string; start: string; end: string; allDay: boolean }[] = []
  let omitted = 0
  for (const event of events) {
    if (value(event.status) === 'CANCELLED' || value(event.transparency) === 'TRANSPARENT') continue
    if (!event.start || !Number.isFinite(event.start.getTime())) throw new Error('Een agenda-afspraak heeft geen geldige starttijd.')
    if (event.rrule && /FREQ=(?:SECONDLY|MINUTELY|HOURLY)/.test(event.rrule.toString())) {
      throw new RangeError('Herhalingen korter dan één dag worden niet ondersteund.')
    }
    const instances = ical.expandRecurringEvent(event, {
      from, to: until, expandOngoing: true, maxIterations: 10000,
    })
    for (const entry of instances) {
      if (value(entry.event.status) === 'CANCELLED' || value(entry.event.transparency) === 'TRANSPARENT') continue
      if (!Number.isFinite(entry.start.getTime()) || !Number.isFinite(entry.end.getTime())) throw new Error('Ongeldige agendatijd.')
      const start = entry.isFullDay ? calendarInstant(entry.start.toISOString().slice(0, 10) + 'T00:00', zone) : entry.start.toISOString()
      const end = entry.isFullDay ? calendarInstant(entry.end.toISOString().slice(0, 10) + 'T00:00', zone) : entry.end.toISOString()
      if (Date.parse(end) <= Date.parse(start)) { omitted++; continue }
      if (Date.parse(end) <= from.getTime() || Date.parse(start) >= until.getTime()) continue
      if (result.length >= maximum) throw new RangeError('Er staan te veel afspraken in de gekozen periode.')
      result.push({
        id: entry.isRecurring ? event.uid + '/' + (entry.event.recurrenceid?.toISOString() ?? start) : event.uid,
        title: value(entry.event.summary).trim(), description: value(entry.event.description).trim(),
        start, end, allDay: entry.isFullDay,
      })
    }
  }
  return { events: result, omitted }
}
