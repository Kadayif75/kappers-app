import { Temporal } from '@js-temporal/polyfill'

export const salonTimeZone = 'Europe/Amsterdam'
export const dayMs = 86_400_000

export function validTimeZone(value: string) {
  try {
    return value.length <= 64 && Boolean(new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone)
  } catch {
    return false
  }
}

// A wall clock time in the skipped or repeated DST hour needs an explicit offset.
export function calendarInstant(value: string, zone: string) {
  const clean = value.trim().replace(/(\d) (\d{1,2}:)/, '$1T$2')
  if (/(?:Z|[+-]\d{2}:\d{2})$/i.test(clean)) return Temporal.Instant.from(clean).toString()
  const dayFirst = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:T(.*))?$/.exec(clean)
  const normalized = dayFirst
    ? dayFirst[3] + '-' + dayFirst[2].padStart(2, '0') + '-' + dayFirst[1].padStart(2, '0') + (dayFirst[4] ? 'T' + dayFirst[4] : '')
    : clean
  if (!normalized.includes('T')) throw new Error('Tijd ontbreekt.')
  return Temporal.PlainDateTime.from(normalized.replace(/T(\d):/, 'T0$1'))
    .toZonedDateTime(zone, { disambiguation: 'reject' }).toInstant().toString()
}

export function asIso(date: number) {
  return new Date(date).toISOString()
}
