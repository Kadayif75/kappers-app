'use client'
import BookingLayout from '@/components/BookingLayout'
import LoadingStatus from '@/components/LoadingStatus'
import ui from '@/components/booking.module.css'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { calendarDate, offsetDays, salonDay } from '@/app/admin/agenda/agendaDate'
import { bookingService, type BookingReceipt } from '@/services/bookingService'
import type { AvailableSlot, BookingChoice } from '@/lib/bookingSchedule'
import type { OpeningDay } from '@/lib/salonSettings'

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
}

const euros = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })

const fullDay = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'full', timeZone: 'UTC' })
const calendarRange = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', timeZone: 'UTC' })

function BookingCalendar({ hours, workingDays, selected, onSelect }: {
  hours: OpeningDay[]
  workingDays: number[]
  selected: string
  onSelect: (date: string) => void
}) {
  const today = salonDay(new Date())
  const first = calendarDate(today)
  const last = calendarDate(offsetDays(today, 13))
  return <fieldset className={ui.calendar}>
    <legend className="sr-only">Kies een dag</legend>
    <div className={ui.calendarRange}>{calendarRange.formatRange(first, last)}</div>
    <div className={ui.calendarDays}>
      {['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'].map(day =>
        <span key={day} aria-hidden="true" className={ui.weekday}>{day}</span>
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
  const [slots, setSlots] = useState<AvailableSlot[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch('/api/bookings/availability', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestBody,
          signal: controller.signal,
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Tijdstippen ophalen is mislukt.')
        if (!controller.signal.aborted) setSlots(data.slots)
      } catch (problem) {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'Tijdstippen ophalen is mislukt.')
      }
    }
    void load()
    return () => controller.abort()
  }, [requestBody, attempt])

  return <section className={ui.section} aria-label="Beschikbare tijdstippen">
    <h3 className="font-semibold">Beschikbare tijdstippen</h3>
    {error ? <div className={ui.notice} role="alert">
      <p>{error}</p>
      <button className={ui.secondary} onClick={() => { setError(''); setAttempt(n => n + 1) }}>Opnieuw proberen</button>
    </div> : slots === null ? <LoadingStatus>Tijdstippen laden…</LoadingStatus>
      : slots.length === 0 ? <p role="status" className={ui.notice}>Er is geen plek voor deze behandeling op deze dag. Kies een andere datum.</p>
      : <div className={ui.grid}>{slots.map(slot =>
        <button key={slot.booking_time} className={ui.slot} onClick={() => onSelect(slot)}>{slot.time}</button>
      )}</div>}
  </section>
}

export default function PublicBooking({ embedded = false }: { embedded?: boolean }) {
  const { slug } = useParams<{ slug: string }>()
  const [step, setStep] = useState(1)
  const [page, setPage] = useState<BookingPage | null>(null)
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
        const response = await fetch(`/api/salons?slug=${encodeURIComponent(slug)}`, { cache: 'no-store', signal: controller.signal })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        setPage(data)
      } catch (problem) {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'De salon kon niet worden geladen.')
      }
    }
    void load()
    return () => controller.abort()
  }, [slug])

  if (!page) return (
    <BookingLayout embedded={embedded}>
      {error ? <p role="alert">{error} {!embedded && <Link href="/">Terug naar salons</Link>}</p>
        : <LoadingStatus>Salon laden…</LoadingStatus>}
    </BookingLayout>
  )

  const { salon, services, hours, messages, reviews } = page
  const employees = page.employees.filter(emp => selectedServices.every(service => service.employees.includes(emp.id)))
  const totalDuration = selectedServices.reduce((total, service) => total + service.duration, 0)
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
      const response = await fetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: customerEmail, booking: { ...choice, booking_time: selectedSlot.booking_time } }),
      })
      const data = await response.json()
      if (!response.ok || !data.success) throw Error(data.error || 'De code kon niet worden verstuurd.')
      setOtpCode('')
      setCodeSent(true)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'De code kon niet worden verstuurd.')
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
      }))
      goTo(5)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'De boeking kon niet worden verwerkt.')
    } finally {
      setPending(false)
    }
  }

  const steps = ['Behandelingen', 'Medewerker', 'Datum en tijd', 'Jouw gegevens']
  return (
    <BookingLayout embedded={embedded}>
      <h1>{salon.name}</h1>
      {page.developerPreview && <p className={ui.notice} role="status">Ontwikkelmodus · Je test als saloneigenaar. Bevestigde afspraken komen in je agenda en kunnen e-mails versturen.</p>}
      {salon.address && <p>{salon.address}</p>}
      {step === 1 && salon.intro && <p className="mt-3 whitespace-pre-line">{salon.intro}</p>}
      {!page.bookable && <p role="status" className={ui.notice}>Deze salon neemt momenteel geen online afspraken aan. Neem rechtstreeks contact op met de salon om een afspraak te maken.</p>}
      {messages.map((message, index) => <p role="status" className={ui.notice} key={index}>{message}</p>)}
      {error && <p role="alert" className={ui.notice}>{error}</p>}
      {page.bookable && step <= steps.length && <>
        <div className={ui.progress} aria-hidden="true">{steps.map((label, index) => <span key={label} data-filled={index < step} />)}</div>
        <div className={ui.step}><span>Stap {step} van {steps.length}</span>{step > 1 && <button disabled={pending} onClick={() => goTo(step - 1)}>← Terug</button>}</div>
      </>}
      <section className={ui.section}>
        <h2>{step === 5 ? 'Afspraak bevestigd' : steps[step - 1]}</h2>
        {step === 1 && <>
          <div className={ui.options}>
            {!services.length && <p className={ui.muted}>Er zijn nog geen behandelingen beschikbaar.</p>}
            {services.map(service => {
              const selected = selectedServices.some(item => item.id === service.id)
              return <button key={service.id} className={ui.choice} aria-pressed={selected} disabled={!page.bookable || !service.employees.length} onClick={() => toggleService(service)}>
                <span><strong>{service.name}</strong>{service.description && <small>{service.description}</small>}<small>{service.duration} min{!service.employees.length && ' · Geen medewerker beschikbaar'}</small></span>
                <span className="whitespace-nowrap">{selected && '✓ '}{euros.format(service.price)}</span>
              </button>
            })}
          </div>
          {selectedServices.length > 0 && <div className={ui.actions}><button className={ui.primary} onClick={() => goTo(2)}>Verder · {totalDuration} min · {totalPrice}</button></div>}
          {reviews.length > 0 && <section className={ui.section}><h2>Reviews</h2>{reviews.map(review => <figure key={review.id} className={ui.review}>
            <figcaption><strong>{review.name}</strong> · {review.rating}/5</figcaption><blockquote>{review.text}</blockquote>{review.barber && <small>Geholpen door {review.barber}</small>}
          </figure>)}</section>}
        </>}
        {step === 2 && <div className={ui.options}>
          {!employees.length && <p>Geen medewerker kan deze combinatie uitvoeren. Kies andere behandelingen.</p>}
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
          <div><dt>Behandeling</dt><dd>{selectedServices.map(s => s.name).join(' + ')}</dd></div>
          <div><dt>Medewerker</dt><dd>{selectedEmp?.name}</dd></div>
          <div><dt>Wanneer</dt><dd>{selectedDate.split('-').reverse().join('-')} · {selectedSlot?.time}</dd></div>
          <div><dt>Totaal</dt><dd>{totalPrice} · {totalDuration} min</dd></div>
        </dl>}
        {step === 4 && <form className={ui.form} onSubmit={event => {
          event.preventDefault()
          if (!pending) void (codeSent ? confirmBooking() : sendBookingCode())
        }}>
          <label>Naam<input autoComplete="name" maxLength={150} required value={customerName} onChange={e => setCustomerName(e.target.value)} /></label>
          <label>E-mailadres<input type="email" autoComplete="email" maxLength={254} required disabled={pending} value={customerEmail}
            onChange={e => { setCustomerEmail(e.target.value); setCodeSent(false); setOtpCode('') }} /></label>
          <label>Opmerkingen (optioneel)<textarea rows={3} maxLength={2000} value={customerNotes} onChange={e => setCustomerNotes(e.target.value)} /></label>
          {codeSent && <>
            <p role="status">We hebben een code naar je e-mailadres gestuurd.</p>
            <label>E-mailcode<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={otpCode} onChange={e => setOtpCode(e.target.value)} /></label>
          </>}
          <div className={ui.actions}>
            <button type="submit" className={ui.primary} disabled={pending}>
              {pending ? 'Even geduld…' : codeSent ? 'Afspraak bevestigen' : 'Verstuur e-mailcode'}
            </button>
            {codeSent && <button type="button" className={ui.secondary} disabled={pending} onClick={() => void sendBookingCode()}>Nieuwe code sturen</button>}
          </div>
        </form>}
        {step === 5 && receipt && <>
          <p className={ui.notice}>{receipt.emailed ? 'Je ontvangt de bevestiging per e-mail.' : 'Bewaar de annuleringslink. Er is geen bevestiging per e-mail verstuurd.'}</p>
          <div className={ui.actions}>
            {!embedded && <Link className={ui.primary} href="/">Terug naar salons</Link>}
            <a className={ui.secondary} href={receipt.cancelPath} target={embedded ? '_blank' : undefined}
              rel={embedded ? 'noopener noreferrer' : undefined}>Afspraak annuleren</a>
          </div>
        </>}
      </section>
    </BookingLayout>
  )
}
