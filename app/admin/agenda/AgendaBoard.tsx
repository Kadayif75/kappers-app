'use client'
import { Translated } from '@/components/LanguageProvider'

import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { Ban, CalendarDays, Check, Download, Plus, Upload, X } from 'lucide-react'
import Link from 'next/link'
import type { ExternalBlock } from '@/lib/calendar/busy'
import { closedPeriods, minutes, type Closure, type OpeningDay } from '@/lib/salonSettings'
import { downloadCsv } from '@/lib/downloadCsv'
import { calendarDate, clock, salonDay, salonMinute } from './agendaDate'
import MonthCalendar from '../MonthCalendar'
import shell from '../barbr.module.css'
import type { AppointmentSlot } from './NewAppointment'
import styles from './agenda.module.css'

export type AgendaEmployee = { id: string; name: string; is_active?: boolean; working_days?: number[]; start_time?: string; end_time?: string }
export type AgendaBooking = {
  id: string
  employee_id: string | null
  employees?: { name: string } | null
  booking_time: string
  customer_name: string
  customer_email?: string | null
  service_names?: string
  status?: string
  tip?: number
  total_duration?: number | string | null
  total_price?: number | string | null
}

type Event = { booking: AgendaBooking; start: number; end: number; staffId: string }
type PositionedEvent = Event & { lane: number; lanes: number }
const dateLabel = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'full', timeZone: 'UTC' })
const formatter = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
const orphan = 'zonder-medewerker'
const dayLength = 24 * 60

function eventsOnDay(bookings: AgendaBooking[], selected: string) {
  const date = calendarDate(selected).getTime()
  const minutesFromDay = (instant: Date) =>
    (calendarDate(salonDay(instant)).getTime() - date) / 60_000 + salonMinute(instant)

  return bookings.flatMap(booking => {
    const instant = new Date(booking.booking_time)
    if (!Number.isFinite(instant.getTime()) || !booking.booking_time) return []
    const duration = Math.max(1, Number(booking.total_duration) || 30)
    const finish = new Date(instant.getTime() + duration * 60_000)
    if (!Number.isFinite(finish.getTime())) return []
    const starts = minutesFromDay(instant)
    const ends = Math.max(starts + 1, minutesFromDay(finish))
    if (starts >= dayLength || ends <= 0) return []
    return [{ booking, start: Math.max(0, starts), end: Math.min(dayLength, ends), staffId: booking.employee_id || orphan }]
  }).sort((a, b) => a.start - b.start)
}

function externalOnDay(blocks: ExternalBlock[], selected: string) {
  const date = calendarDate(selected).getTime()
  const offset = (value: string) => {
    const instant = new Date(value)
    return (calendarDate(salonDay(instant)).getTime() - date) / 60_000 + salonMinute(instant)
  }
  const byEmployee = new Map<string, { start: number; end: number }[]>()
  for (const block of blocks) {
    const start = Math.max(0, offset(block.starts_at))
    const end = Math.min(dayLength, offset(block.ends_at))
    if (end <= start) continue
    const periods = byEmployee.get(block.employee_id) ?? []
    periods.push({ start, end })
    byEmployee.set(block.employee_id, periods)
  }
  return byEmployee
}

function positionEvents(events: Event[]) {
  const positioned: PositionedEvent[] = []
  let group: PositionedEvent[] = []
  let laneEnds: number[] = []
  let groupEnd = 0

  function finishGroup() {
    for (const event of group) event.lanes = laneEnds.length
    positioned.push(...group)
  }

  for (const event of events) {
    if (event.start >= groupEnd && group.length) {
      finishGroup()
      group = []
      laneEnds = []
    }
    const emptyLane = laneEnds.findIndex(end => end <= event.start)
    const lane = emptyLane < 0 ? laneEnds.length : emptyLane
    laneEnds[lane] = event.end
    groupEnd = Math.max(...laneEnds)
    group.push({ ...event, lane, lanes: 1 })
  }
  finishGroup()
  return positioned
}

function downloadDay(day: string, events: Event[], employees: Map<string, AgendaEmployee>) {
  const rows = [
    ['Datum', 'Van', 'Tot', 'Klant', 'Medewerker', 'Behandeling'],
    ...events.map(({ booking, staffId, start, end }) => [
      day, clock(start), clock(end), booking.customer_name,
      employees.get(staffId)?.name ?? '', booking.service_names ?? '',
    ]),
  ]
  downloadCsv(`agenda-${day}.csv`, rows)
}

export default function AgendaBoard({
  bookings, employees, selected, status, openingHours, closures, onSelect, onSave, onCreate, externalBusy, canImport,
}: {
  bookings: AgendaBooking[]
  employees: AgendaEmployee[]
  selected: string
  onSelect: (date: string) => void
  status?: string
  openingHours: OpeningDay[]
  closures: Closure[]
  externalBusy?: ExternalBlock[]
  canImport?: boolean
  onCreate?: (slot: AppointmentSlot) => void
  onSave?: (id: string, status: string, tip: number) => Promise<boolean>
}) {
  const [calendarReset, resetCalendar] = useState(0)
  const [hidden, setHidden] = useState<string[]>([])
  const [focused, setFocused] = useState<Event | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const staff = new Map(employees.filter(employee => employee.is_active !== false).map(employee => [employee.id, employee]))
  const events = useMemo(() => eventsOnDay(bookings, selected), [bookings, selected])
  for (const event of events) {
    if (!staff.has(event.staffId)) {
      staff.set(event.staffId, {
        id: event.staffId,
        name: event.booking.employees?.name || 'Onbekende medewerker',
      })
    }
  }
  const visibleStaff = [...staff.values()].filter(employee => !hidden.includes(employee.id))
  const visibleEvents = events.filter(event => !hidden.includes(event.staffId))
  const weekday = calendarDate(selected).getUTCDay()
  const day = openingHours[(weekday + 6) % 7]
  const blocked = closedPeriods(closures, selected)
  const closed = !day?.open || blocked.some(range => range.start === 0 && range.end === dayLength)
  const periods = closed ? [] : day.slots.map(slot => ({ start: minutes(slot.start), end: minutes(slot.end) }))
  let startHour = Math.max(0, Math.min(8, ...periods.map(item => Math.floor(item.start / 60) - 1)))
  let endHour = Math.min(24, Math.max(21, ...periods.map(item => Math.ceil(item.end / 60) + 1)))
  const byStaff = new Map<string, Event[]>()
  const externalByStaff = useMemo(() => externalOnDay(externalBusy ?? [], selected), [externalBusy, selected])
  for (const event of visibleEvents) {
    const employeeEvents = byStaff.get(event.staffId) ?? []
    employeeEvents.push(event)
    byStaff.set(event.staffId, employeeEvents)
    startHour = Math.min(startHour, Math.floor(event.start / 60))
    endHour = Math.max(endHour, Math.ceil(event.end / 60))
  }
  for (const employee of visibleStaff) {
    for (const range of externalByStaff.get(employee.id) ?? []) {
      startHour = Math.min(startHour, Math.floor(range.start / 60))
      endHour = Math.max(endHour, Math.ceil(range.end / 60))
    }
  }
  const now = new Date()
  const today = salonDay(now)
  const slotsByStaff = new Map(visibleStaff.map(employee => {
    const slots: number[] = []
    const active = employees.some(item => item.id === employee.id && item.is_active !== false)
    if (!status && active && employee.working_days?.includes(weekday) && selected >= today) {
      for (const period of periods) {
        const start = Math.max(period.start, minutes(employee.start_time || '09:00'))
        const end = Math.min(period.end, minutes(employee.end_time || '18:00'))
        for (let at = Math.ceil(start / 15) * 15; at < end; at += 15) {
          if (selected === today && at <= salonMinute(now)) continue
          const until = Math.min(end, at + 15)
          if (blocked.some(range => range.start < until && range.end > at)) continue
          if (byStaff.get(employee.id)?.some(event => event.start < until && event.end > at)) continue
          if (externalByStaff.get(employee.id)?.some(range => range.start < until && range.end > at)) continue
          slots.push(at)
        }
      }
    }
    return [employee.id, [...new Set(slots)]]
  }))
  const firstSlot = visibleStaff.flatMap(employee =>
    (slotsByStaff.get(employee.id) ?? []).slice(0, 1).map(time => ({ employee, time })),
  ).sort((a, b) => a.time - b.time)[0]

  function addAppointment(employee: AgendaEmployee, time: number) {
    onCreate?.({ employeeId: employee.id, employeeName: employee.name, time: clock(time), date: selected })
  }

  const hours = Array.from({ length: endHour - startHour + 1 }, (_, index) => startHour + index)

  function openAppointment(event: Event) {
    setSaveFailed(false)
    setFocused(event)
    dialog.current?.showModal()
  }

  return (
    <main className={styles.agenda}>
      <aside className={styles.rail} aria-label="Datum en medewerkers">
        <MonthCalendar key={calendarReset} selected={selected} onSelect={onSelect} />
        <fieldset className={styles.filters}>
          <legend><Translated value={"Medewerkers"} /></legend>
          {[...staff.values()].map(({ id, name }) => (
            <button type="button" role="switch" aria-checked={!hidden.includes(id)} className={styles.employee}
              onClick={() => setHidden(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id])} key={id}>
              <span className={styles.switch} aria-hidden="true" />{name}
            </button>
          ))}
        </fieldset>
      </aside>
      <div className={styles.viewport} role="region" aria-label="Dagplanning" tabIndex={0}>
        <div className={styles.board} style={{ '--columns': Math.max(1, visibleStaff.length) } as CSSProperties}>
          <header className={styles.toolbar}>
            <h2>{dateLabel.format(calendarDate(selected))}</h2>
            <span className="sr-only" aria-live="polite">{dateLabel.format(calendarDate(selected))}</span>
            <div className={styles.tools}>
              <button type="button" className={styles.icon} title="Naar vandaag" aria-label="Naar vandaag"
                onClick={() => {
                  onSelect(salonDay(new Date()))
                  resetCalendar(revision => revision + 1)
                }}><CalendarDays size={16} /></button>
              <button type="button" className={styles.icon} title="Agenda exporteren" aria-label="Agenda exporteren"
                disabled={!visibleEvents.length} onClick={() => downloadDay(selected, visibleEvents, staff)}><Upload size={16} /></button>
              {canImport && <Link href="/admin/agenda/importeren" className={styles.icon} title="Afspraken importeren" aria-label="Afspraken importeren"><Download size={16} aria-hidden="true" /></Link>}
              {onCreate && <button type="button" className={styles.icon} title="Nieuwe afspraak" aria-label="Nieuwe afspraak"
                disabled={!firstSlot} onClick={() => addAppointment(firstSlot.employee, firstSlot.time)}><Plus size={16} /></button>}
            </div>
          </header>
          <div className={styles.columnHeads}>
            <span />
            {visibleStaff.map(employee => {
              const [first, ...rest] = employee.name.trim().split(/\s+/)
              const last = rest.at(-1)
              return (
                <div className={styles.columnHead} key={employee.id} title={employee.name}>
                  <span className={`${shell.avatar} ${styles.avatar}`} aria-hidden="true">{first[0]}{last?.[0]}</span>
                  <span className={styles.columnName}>{first}{last ? ` ${last[0]}.` : ''}</span>
                  <span className={styles.blockIcon} aria-hidden="true"><Ban size={12} /></span>
                </div>
              )
            })}
          </div>
          {status ? <p className={styles.message} role="status">{status}</p> : null}
          {!status && !visibleEvents.length && !visibleStaff.some(employee => externalByStaff.get(employee.id)?.length) ? (
            <p className={styles.message} role="status">{closed ? 'De salon is gesloten.' : visibleStaff.length ? 'Geen afspraken op deze dag.' : 'Geen medewerkers geselecteerd.'}</p>
          ) : null}
          <div className={styles.timeline} style={{
            '--hours': endHour - startHour,
          } as CSSProperties}>
            <div className={styles.hourLabels} aria-hidden="true">
              {hours.map(hour => <span key={hour}>{clock(hour * 60)}</span>)}
            </div>
            {visibleStaff.map(employee => (
              <section className={styles.track} key={employee.id} aria-label={employee.name}>
                {(!employee.working_days || employee.working_days.includes(weekday)) && periods.map(period => {
                  const start = Math.max(period.start, employee.start_time ? minutes(employee.start_time) : 0)
                  const end = Math.min(period.end, employee.end_time ? minutes(employee.end_time) : dayLength)
                  return end > start && <span key={period.start} className={styles.available} aria-hidden="true"
                    style={{ top: (start - startHour * 60) * 1.4 + 10, height: (end - start) * 1.4 }} />
                })}
                {blocked.map((range, index) => <span key={index} className={styles.closed} aria-hidden="true"
                  style={{ top: (range.start - startHour * 60) * 1.4 + 10, height: (range.end - range.start) * 1.4 }} />)}
                {externalByStaff.get(employee.id)?.map(range => <div key={range.start + ':' + range.end} className={styles.external}
                  title={'Extern bezet · ' + clock(range.start) + ' – ' + clock(range.end)}
                  style={{ top: (range.start - startHour * 60) * 1.4 + 10, height: (range.end - range.start) * 1.4 }}>
                  <Translated value="Extern bezet" /><span className="sr-only"> {clock(range.start)} – {clock(range.end)}</span>
                </div>)}
                {onCreate && slotsByStaff.get(employee.id)?.map(at => (
                  <button type="button" key={at} className={styles.slot}
                    aria-label={`Nieuwe afspraak om ${clock(at)} bij ${employee.name}`}
                    onClick={() => addAppointment(employee, at)}
                    style={{ top: (at - startHour * 60) * 1.4 + 10 }}>
                    <Plus size={12} aria-hidden="true" />
                  </button>
                ))}
                {positionEvents(byStaff.get(employee.id) ?? []).map(event => (
                  <button type="button" key={event.booking.id} className={styles.event}
                    data-short={event.end - event.start <= 19} data-cancelled={event.booking.status === 'cancelled'}
                    aria-label={`${event.booking.customer_name}, ${clock(event.start)} tot ${clock(event.end)}, ${employee.name}`}
                    onClick={() => openAppointment(event)}
                    style={{
                      top: (event.start - startHour * 60) * 1.4 + 11,
                      height: Math.max(17, (event.end - event.start) * 1.4 - 2),
                      left: `calc(${100 * event.lane / event.lanes}% + 4px)`,
                      width: `calc(${100 / event.lanes}% - 8px)`,
                    }}>
                    <span className={styles.customer}>
                      {['confirmed', 'completed'].includes(event.booking.status ?? '') ? <Check size={12} /> : null}
                      <span>{event.booking.customer_name}</span>
                    </span>
                    <span className={styles.time}>{clock(event.start)} - {clock(event.end)}</span>
                  </button>
                ))}
              </section>
            ))}
          </div>
        </div>
      </div>
      <dialog ref={dialog} onCancel={event => { if (saving) event.preventDefault() }} className={styles.dialog} onClose={() => setFocused(null)} aria-labelledby="appointment-title">
        {focused ? (
          <>
            <header><h2 id="appointment-title">{focused.booking.customer_name}</h2>
              <form method="dialog"><button disabled={saving} className={styles.icon} aria-label="Sluiten"><X size={18} /></button></form>
            </header>
            <dl>
              <div><dt><Translated value={"Datum"} /></dt><dd>{dateLabel.format(calendarDate(selected))}</dd></div>
              <div><dt><Translated value={"Tijd"} /></dt><dd>{clock(focused.start)} – {clock(focused.end)}</dd></div>
              <div><dt><Translated value={"Medewerker"} /></dt><dd>{staff.get(focused.staffId)?.name}</dd></div>
              {focused.booking.service_names ? <div><dt><Translated value={"Behandeling"} /></dt><dd>{focused.booking.service_names}</dd></div> : null}
              {focused.booking.customer_email ? <div><dt><Translated value={"E-mail"} /></dt><dd>{focused.booking.customer_email}</dd></div> : null}
              {focused.booking.total_price != null ? <div><dt><Translated value={"Prijs"} /></dt><dd>{formatter.format(Number(focused.booking.total_price))}</dd></div> : null}
            </dl>
            {onSave && <form className={styles.edit} onSubmit={async event => {
              event.preventDefault()
              if (saving) return
              const form = new FormData(event.currentTarget)
              const status = String(form.get('status'))
              const tip = status === 'cancelled' || status === 'no_show' ? 0 : Number(form.get('tip'))
              setSaving(true)
              const saved = await onSave(focused.booking.id, status, tip)
              setSaving(false)
              setSaveFailed(!saved)
              if (saved) dialog.current?.close()
            }}>
              <label><Translated value={"Status"} />
                <select name="status" defaultValue={focused.booking.status || 'confirmed'}>
                  <option value="confirmed"><Translated value={"Bevestigd"} /></option>
                  <option value="completed"><Translated value={"Afgerond"} /></option>
                  <option value="no_show"><Translated value={"Niet verschenen"} /></option>
                  <option value="cancelled"><Translated value={"Geannuleerd"} /></option>
                </select>
              </label>
              <label><Translated value={"Fooi (€)"} />
                <input type="number" name="tip" min="0" step="0.01" max="9999999" defaultValue={focused.booking.tip ?? 0} />
              </label>
              {saveFailed && <p role="alert"><Translated value={"Opslaan mislukt. Controleer of het tijdslot nog beschikbaar is."} /></p>}
              <button disabled={saving}>{saving ? 'Opslaan…' : 'Opslaan'}</button>
            </form>}
          </>
        ) : null}
      </dialog>
    </main>
  )
}
