'use client'
import { apiFetch } from '@/services/http'
import BookingLayout from '@/components/BookingLayout'
import LoadingStatus from '@/components/LoadingStatus'
import ui from '@/components/booking.module.css'
import { useLanguage, useLocalizedCopy } from '@/components/LanguageProvider'
import { bookingCopy } from '@/lib/bookingCopy'
import { intlLocale, languageHeader } from '@/lib/language'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { calendarDate, offsetDays, salonDay } from '@/app/admin/agenda/agendaDate'
import { bookingService, type BookingReceipt } from '@/services/bookingService'
import type { AvailableSlot, BookingChoice } from '@/lib/bookingSchedule'
import type { OpeningDay } from '@/lib/salonSettings'
import type { WidgetAppearance } from '@/lib/widgetAppearance'

type Service = { id: string; name: string; price: number; duration: number; description?: string; employees: string[] }
type Employee = { id: string; name: string; specialty?: string; photo?: string; working_days: number[] }
type BookingPage = {
  salon: { id: string; name: string; address?: string; intro?: string }
  bookable: boolean
  developerPreview: boolean
  services: Service[]
  employees: Employee[]
  hours: OpeningDay[]
  messages: string[]
  reviews: { id: string; name: string; rating: number; text: string; barber: string }[]
  widgetAppearance?: WidgetAppearance | null
}

function BookingCalendar({ hours, workingDays, selected, onSelect }: {
  hours: OpeningDay[]
  workingDays: number[]
  selected: string
  onSelect: (date: string) => void
}) {
  const { language, locale } = useLanguage()
  const copy = useLocalizedCopy(bookingCopy)
  const formatting = locale === language ? intlLocale[language] : locale
  const fullDay = new Intl.DateTimeFormat(formatting, { dateStyle: 'full', timeZone: 'UTC' })
  const calendarRange = new Intl.DateTimeFormat(formatting, { day: 'numeric', month: 'long', timeZone: 'UTC' })
  const weekdayName = new Intl.DateTimeFormat(formatting, { weekday: 'short', timeZone: 'UTC' })
  const today = salonDay(new Date())
  const first = calendarDate(today)
  const last = calendarDate(offsetDays(today, 13))
  return <fieldset className={ui.calendar}>
    <legend className="sr-only">{copy.chooseDay}</legend>
    <div className={ui.calendarRange}>{calendarRange.formatRange(first, last)}</div>
    <div className={ui.calendarDays}>
      {Array.from({ length: 7 }, (_, index) =>
        <span key={index} aria-hidden="true" className={ui.weekday}>{weekdayName.format(Date.UTC(2026, 0, 5 + index))}</span>
      )}
      {Array.from({ length: 14 }, (_, index) => {
        const date = offsetDays(today, index)
        const day = calendarDate(date)
        const weekday = day.getUTCDay()
        const column = (weekday + 6) % 7
        return <button key={date} type="button" className={ui.calendarDay}
          style={index === 0 ? { gridColumnStart: column + 1 } : undefined}
          disabled={!hours[column]?.open || !workingDays.includes(weekday)}
          aria-label={fullDay.format(day)} aria-current={index === 0 ? 'date' : undefined}
          aria-pressed={selected === date} onClick={() => onSelect(date)}>
          <span>{day.getUTCDate()}</span>
        </button>
      })}
    </div>
  </fieldset>
}

function DailyTimes({ requestBody, onSelect }: { requestBody: string; onSelect: (slot: AvailableSlot) => void }) {
  const { language } = useLanguage()
  const copy = useLocalizedCopy(bookingCopy)
  const [slots, setSlots] = useState<AvailableSlot[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await apiFetch('/api/bookings/availability', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', [languageHeader]: language },
          body: requestBody,
          signal: controller.signal,
        })
        const data = await response.json()
        if (!response.ok) throw new Error(response.status === 429 ? copy.rateLimited : data.error || copy.timesError)
        if (!controller.signal.aborted) {
          setSlots(data.slots)
          setError('')
        }
      } catch (problem) {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : copy.timesError)
      }
    }
    void load()
    return () => controller.abort()
  }, [requestBody, attempt, language, copy])

  return <section className={ui.section} aria-label={copy.times}>
    <h3 className="font-semibold">{copy.times}</h3>
    {error ? <div className={ui.notice} role="alert">
      <p>{error}</p>
      <button className={ui.secondary} onClick={() => { setError(''); setAttempt(n => n + 1) }}>{copy.retry}</button>
    </div> : slots === null ? <LoadingStatus>{copy.loadingTimes}</LoadingStatus>
      : slots.length === 0 ? <p role="status" className={ui.notice}>{copy.noTimes}</p>
      : <div className={ui.grid}>{slots.map(slot =>
        <button key={slot.booking_time} className={ui.slot} onClick={() => onSelect(slot)}>{slot.time}</button>
      )}</div>}
  </section>
}

export default function PublicBooking({ embedded = false }: { embedded?: boolean }) {
  const { language, locale } = useLanguage()
  const copy = useLocalizedCopy(bookingCopy)
  const { slug, salonId } = useParams<{ slug?: string; salonId?: string }>()
  const [step, setStep] = useState(1)
  const [page, setPage] = useState<BookingPage | null>(null)
  const [loadError, setLoadError] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [selectedServices, setSelectedServices] = useState<Service[]>([])
  const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null)
  const [selectedDate, setSelectedDate] = useState('')
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null)
  const [customerName, setCustomerName] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [customerNotes, setCustomerNotes] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [pending, setPending] = useState(false)
  const [receipt, setReceipt] = useState<BookingReceipt | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const query = new URLSearchParams(salonId === undefined ? [['slug', slug ?? '']] : [['salonId', salonId]])
        if (embedded) query.set('widget', '1')
        const response = await apiFetch(`/api/salons?${query}`, { cache: 'no-store', signal: controller.signal })
        const data = await response.json()
        if (!response.ok) {
          if (!controller.signal.aborted) setLoadError(response.status)
          return
        }
        setPage(data)
      } catch {
        if (!controller.signal.aborted) setLoadError(503)
      }
    }
    void load()
    return () => controller.abort()
  }, [slug, salonId, embedded])

  if (!page) return (
    <BookingLayout embedded={embedded}>
      {loadError ? <p role="alert">{loadError === 404 ? copy.salonNotFound : copy.loadError} {!embedded && <Link href="/">{copy.backToSalons}</Link>}</p>
        : <LoadingStatus>{copy.loadingSalon}</LoadingStatus>}
    </BookingLayout>
  )

  const { salon, services, hours, messages, reviews } = page
  const employees = page.employees.filter(emp => selectedServices.every(service => service.employees.includes(emp.id)))
  const totalDuration = selectedServices.reduce((total, service) => total + service.duration, 0)
  const formatting = locale === language ? intlLocale[language] : locale
  const euros = new Intl.NumberFormat(formatting, { style: 'currency', currency: 'EUR' })
  const totalPrice = euros.format(selectedServices.reduce((total, service) => total + service.price, 0))
  const choice: BookingChoice = {
    salon_id: salon.id,
    employee_id: selectedEmp?.id ?? '',
    date: selectedDate,
    service_ids: selectedServices.map(service => service.id),
  }

  function goTo(next: number) {
    setError('')
    setStep(next)
  }

  function toggleService(service: Service) {
    setSelectedServices(current => current.some(item => item.id === service.id)
      ? current.filter(item => item.id !== service.id)
      : [...current, service])
  }

  async function sendBookingCode() {
    if (!selectedSlot) return
    setPending(true)
    setError('')
    try {
      const response = await apiFetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', [languageHeader]: language },
        body: JSON.stringify({ email: customerEmail, booking: { ...choice, booking_time: selectedSlot.booking_time } }),
      })
      const data = await response.json()
      if (!response.ok || !data.success) throw Error(response.status === 429 ? copy.rateLimited : data.error || copy.codeError)
      setOtpCode('')
      setCodeSent(true)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : copy.codeError)
    } finally {
      setPending(false)
    }
  }

  async function confirmBooking() {
    if (!selectedSlot) return
    setPending(true)
    setError('')
    try {
      setReceipt(await bookingService.createBooking({
        ...choice,
        customer_name: customerName,
        customer_email: customerEmail,
        booking_time: selectedSlot.booking_time,
        notes: customerNotes,
        otpCode,
      }, language))
      goTo(5)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : copy.bookingError)
    } finally {
      setPending(false)
    }
  }

  const steps = [copy.services, copy.employee, copy.dateTime, copy.details]
  return (
    <BookingLayout embedded={embedded} appearance={page.widgetAppearance}>
      <h1>{salon.name}</h1>
      {page.developerPreview && <p className={ui.notice} role="status">{copy.preview}</p>}
      {salon.address && <p>{salon.address}</p>}
      {step === 1 && salon.intro && <p className="mt-3 whitespace-pre-line">{salon.intro}</p>}
      {!page.bookable && <p role="status" className={ui.notice}>{copy.unavailable}</p>}
      {messages.map((message, index) => <p role="status" className={ui.notice} key={index}>{message}</p>)}
      {error && <p role="alert" className={ui.notice}>{error}</p>}
      {page.bookable && step <= steps.length && <>
        <div className={ui.progress} aria-hidden="true">{steps.map((label, index) => <span key={label} data-filled={index < step} />)}</div>
        <div className={ui.step}><span>{copy.step(step, steps.length)}</span>{step > 1 && <button disabled={pending} onClick={() => goTo(step - 1)}>← {copy.back}</button>}</div>
      </>}
      <section className={ui.section}>
        <h2>{step === 5 ? copy.confirmed : steps[step - 1]}</h2>
        {step === 1 && <>
          <div className={ui.options}>
            {!services.length && <p className={ui.muted}>{copy.noServices}</p>}
            {services.map(service => {
              const selected = selectedServices.some(item => item.id === service.id)
              return <button key={service.id} className={ui.choice} aria-pressed={selected} disabled={!page.bookable || !service.employees.length} onClick={() => toggleService(service)}>
                <span><strong>{service.name}</strong>{service.description && <small>{service.description}</small>}<small>{service.duration} min{!service.employees.length && ` · ${copy.noEmployee}`}</small></span>
                <span className="whitespace-nowrap">{selected && '✓ '}{euros.format(service.price)}</span>
              </button>
            })}
          </div>
          {selectedServices.length > 0 && <div className={ui.actions}><button className={ui.primary} onClick={() => goTo(2)}>{copy.next} · {totalDuration} min · {totalPrice}</button></div>}
          {reviews.length > 0 && <section className={ui.section}><h2>{copy.reviews}</h2>{reviews.map(review => <figure key={review.id} className={ui.review}>
            <figcaption><strong>{review.name}</strong> · {review.rating}/5</figcaption><blockquote>{review.text}</blockquote>{review.barber && <small>{copy.helpedBy} {review.barber}</small>}
          </figure>)}</section>}
        </>}
        {step === 2 && <div className={ui.options}>
          {!employees.length && <p>{copy.noMatchingEmployee}</p>}
          {employees.map(emp => <button key={emp.id} className={ui.choice} onClick={() => { setSelectedEmp(emp); setSelectedDate(''); setSelectedSlot(null); goTo(3) }}>
            <span className={ui.person}>{emp.photo ? <Image unoptimized width={42} height={42} className={ui.avatar} src={emp.photo} alt="" /> : <span className={ui.avatar}>{emp.name.charAt(0)}</span>}
            <span><strong>{emp.name}</strong><small>{emp.specialty}</small></span></span><span aria-hidden="true">→</span>
          </button>)}
        </div>}
        {step === 3 && <>
          <BookingCalendar hours={hours} workingDays={selectedEmp?.working_days ?? []} selected={selectedDate}
            onSelect={date => { setSelectedDate(date); setSelectedSlot(null) }} />
          {selectedDate && <DailyTimes key={selectedDate} requestBody={JSON.stringify(choice)} onSelect={slot => {
            setSelectedSlot(slot)
            goTo(4)
          }} />}
        </>}
        {step >= 4 && <dl className={ui.card}>
          <div><dt>{copy.service}</dt><dd>{selectedServices.map(s => s.name).join(' + ')}</dd></div>
          <div><dt>{copy.employee}</dt><dd>{selectedEmp?.name}</dd></div>
          <div><dt>{copy.when}</dt><dd>{selectedDate && new Intl.DateTimeFormat(formatting, { dateStyle: 'medium', timeZone: 'UTC' }).format(calendarDate(selectedDate))} · {selectedSlot?.time}</dd></div>
          <div><dt>{copy.total}</dt><dd>{totalPrice} · {totalDuration} min</dd></div>
        </dl>}
        {step === 4 && <form className={ui.form} onSubmit={event => {
          event.preventDefault()
          if (!pending) void (codeSent ? confirmBooking() : sendBookingCode())
        }}>
          <label>{copy.name}<input autoComplete="name" maxLength={150} required value={customerName} onChange={e => setCustomerName(e.target.value)} /></label>
          <label>{copy.email}<input type="email" autoComplete="email" maxLength={254} required disabled={pending} value={customerEmail}
            onChange={e => { setCustomerEmail(e.target.value); setCodeSent(false); setOtpCode('') }} /></label>
          <label>{copy.notes}<textarea rows={3} maxLength={2000} value={customerNotes} onChange={e => setCustomerNotes(e.target.value)} /></label>
          {codeSent && <>
            <p role="status">{copy.codeSent}</p>
            <label>{copy.code}<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={otpCode} onChange={e => setOtpCode(e.target.value)} /></label>
          </>}
          <div className={ui.actions}>
            <button type="submit" className={ui.primary} disabled={pending}>
              {pending ? copy.waiting : codeSent ? copy.confirm : copy.sendCode}
            </button>
            {codeSent && <button type="button" className={ui.secondary} disabled={pending} onClick={() => void sendBookingCode()}>{copy.resendCode}</button>}
          </div>
        </form>}
        {step === 5 && receipt && <>
          <p className={ui.notice}>{receipt.emailed ? copy.emailed : copy.saveLink}</p>
          <div className={ui.actions}>
            {!embedded && <Link className={ui.primary} href="/">{copy.backToSalons}</Link>}
            <a className={ui.secondary} href={receipt.cancelPath} target={embedded ? '_blank' : undefined}
              rel={embedded ? 'noopener noreferrer' : undefined}>{copy.cancel}</a>
          </div>
        </>}
      </section>
    </BookingLayout>
  )
}
