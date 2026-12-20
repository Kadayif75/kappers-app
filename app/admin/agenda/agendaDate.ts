const timeZone = 'Europe/Amsterdam'
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone })
const timeFormat = new Intl.DateTimeFormat('nl-NL', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export function salonDay(date: Date) {
  return dayFormat.format(date)
}

export function calendarDate(day: string) {
  return new Date(`${day}T00:00:00Z`)
}

export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function salonMinute(date: Date) {
  const [hours, minutes] = timeFormat.format(date).split(':').map(Number)
  return hours * 60 + minutes
}

export function clock(minute: number) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}

export function offsetDays(day: string, days: number) {
  const date = calendarDate(day)
  date.setUTCDate(date.getUTCDate() + days)
  return dayKey(date)
}

export function startOfAgendaWeek(day: string) {
  const weekday = calendarDate(day).getUTCDay()
  return offsetDays(day, -((weekday + 6) % 7))
}

export function agendaWeekRange(week: string) {
  // Include bookings that started on Sunday and end on Monday.
  function midnight(day: string) {
    for (const offset of ['+01:00', '+02:00']) {
      const candidate = new Date(`${day}T00:00:00${offset}`)
      if (salonDay(candidate) === day && salonMinute(candidate) === 0) return candidate.toISOString()
    }
    throw new Error('Ongeldige agendadatum.')
  }
  return { from: midnight(offsetDays(week, -1)), until: midnight(offsetDays(week, 7)) }
}

export function isAgendaWeek(week: string) {
  if (!/^[2-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(week)) return false
  const date = calendarDate(week)
  return Number.isFinite(date.getTime()) && date.getUTCDay() === 1 && dayKey(date) === week
}
