'use client'

import { useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { dayKey } from './agenda/agendaDate'
import styles from './month-calendar.module.css'

const dateLabel = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'full', timeZone: 'UTC' })
const weekdays = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']
const months = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']

export default function MonthCalendar({
  selected, onSelect, latestDay,
}: {
  selected: string
  onSelect: (day: string) => void
  latestDay?: string
}) {
  const [browsingMonth, setBrowsingMonth] = useState<{ selected: string; month: string }>()
  const displayed = browsingMonth?.selected === selected ? browsingMonth.month : selected.slice(0, 7)
  const [year, monthNumber] = displayed.split('-').map(Number)
  const month = monthNumber - 1
  const firstOffset = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7
  const monthLength = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const weeks = Math.ceil((firstOffset + monthLength) / 7)
  const lastMonth = latestDay?.slice(0, 7)

  function changeMonth(nextYear: number, nextMonth: number) {
    const newMonth = dayKey(new Date(Date.UTC(nextYear, nextMonth, 1))).slice(0, 7)
    if (lastMonth && newMonth > lastMonth) return
    setBrowsingMonth({ selected, month: newMonth })
  }

  return (
    <div className={styles.calendar} data-past-only={Boolean(latestDay)}>
      <div className={styles.monthHeader}>
        <button type="button" className={styles.icon} aria-label="Vorige maand" onClick={() => changeMonth(year, month - 1)}><ChevronLeft size={16} /></button>
        <div className={styles.selects}>
          <label>
            <select aria-label="Maand" value={month} onChange={event => changeMonth(year, +event.target.value)}>
              {months.map((label, index) => {
                const disabled = Boolean(lastMonth && dayKey(new Date(Date.UTC(year, index, 1))).slice(0, 7) > lastMonth)
                return <option value={index} key={label} disabled={disabled}>{label}</option>
              })}
            </select>
            <ChevronDown size={12} />
          </label>
          <label>
            <select aria-label="Jaar" value={year} onChange={event => {
              const nextYear = +event.target.value
              const nextMonth = latestDay && nextYear === +latestDay.slice(0, 4)
                ? Math.min(month, +latestDay.slice(5, 7) - 1) : month
              changeMonth(nextYear, nextMonth)
            }}>
              {Array.from({ length: 11 }, (_, index) => year - 5 + index).map(value => (
                <option value={value} key={value} disabled={Boolean(latestDay && value > +latestDay.slice(0, 4))}>{value}</option>
              ))}
            </select>
            <ChevronDown size={12} />
          </label>
        </div>
        <button type="button" className={styles.icon} aria-label="Volgende maand" disabled={displayed === lastMonth}
          onClick={() => changeMonth(year, month + 1)}><ChevronRight size={16} /></button>
      </div>
      <div className={styles.monthGrid}>
        {weekdays.map(label => <span className={styles.weekday} key={label}>{label}</span>)}
        {Array.from({ length: weeks * 7 }, (_, index) => {
          const date = new Date(Date.UTC(year, month, index - firstOffset + 1))
          const key = dayKey(date)
          if (index >= firstOffset + monthLength || (latestDay && index < firstOffset)) return <span key={key} />
          return (
            <button type="button" className={styles.day} data-outside={date.getUTCMonth() !== month}
              aria-label={dateLabel.format(date)} aria-pressed={selected === key} key={key}
              disabled={Boolean(latestDay && key > latestDay)}
              onClick={() => { setBrowsingMonth(undefined); onSelect(key) }}>
              {date.getUTCDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}
