import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calendarInstant } from '../lib/calendar/time.ts'
import { calendarDocument } from '../lib/calendar/ical.ts'
import { externalCalendarUrl } from '../lib/calendar/externalUrl.ts'

test('calendar import honors the source timezone and rejects ambiguous wall clock times', () => {
  assert.equal(calendarInstant('25-07-2027 9:30', 'Europe/Amsterdam'), '2027-07-25T07:30:00Z')
  assert.equal(calendarInstant('2027-07-25T09:30:00+02:00', 'Europe/London'), '2027-07-25T07:30:00Z')
  assert.throws(() => calendarInstant('2027-03-28T02:30', 'Europe/Amsterdam'), RangeError)
  assert.throws(() => calendarInstant('2027-10-31T02:30', 'Europe/Amsterdam'), RangeError)
})

test('calendar downloads use UTC, stable identifiers and folded escaped text', () => {
  const title = 'Knippen, föhnen; resultaat\n' + 'é'.repeat(65)
  const ics = calendarDocument('BARBR', [{ id: 'appointment-16', title, start: '2027-07-01T10:00:00+02:00', end: '2027-07-01T10:30:00+02:00' }])
  assert.match(ics, /DTSTART:20270701T080000Z/)
  assert.match(ics, /UID:appointment-16@barbr\.pw/)
  assert.ok(ics.includes('SUMMARY:Knippen\\, föhnen\\; resultaat\\n'))
  assert.ok(ics.split('\r\n').every(line => Buffer.byteLength(line) <= 75))
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
})

test('only recognized HTTPS feeds can be used as background calendar sources', () => {
  assert.equal(externalCalendarUrl('webcal://p01-caldav.icloud.com/published/2/example'), 'https://p01-caldav.icloud.com/published/2/example')
  assert.ok(externalCalendarUrl('https://calendar.google.com/calendar/ical/salon%40example.invalid/private-example/basic.ics'))
  assert.ok(externalCalendarUrl('https://outlook.live.com/owa/calendar/example/example/calendar.ics'))
  assert.equal(externalCalendarUrl('https://calendar.google.com.evil.example/calendar/ical/x/public/basic.ics'), null)
  assert.equal(externalCalendarUrl('https://calendar.google.com/'), null)
  assert.equal(externalCalendarUrl('http://caldav.icloud.com/published/2/x'), null)
})
