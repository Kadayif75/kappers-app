'use client'
import { apiFetch } from '@/services/http'
import { Translated } from '@/components/LanguageProvider'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { AgendaBooking } from './AgendaBoard'
import { calendarDate } from './agendaDate'
import styles from './agenda.module.css'

export type AppointmentSlot = { employeeId: string; employeeName: string; date: string; time: string }
type Treatment = { id: string; name: string; duration: number; active: boolean; employee_ids: string[] }

const dateLabel = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'full', timeZone: 'UTC' })

export default function NewAppointment({ salonId, slot, onClose, onCreated }: {
  salonId: string
  slot: AppointmentSlot
  onClose: () => void
  onCreated: (booking: AgendaBooking, emailed: boolean) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [services, setServices] = useState<Treatment[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    async function loadServices() {
      try {
        const response = await apiFetch(`/api/services?salon_id=${encodeURIComponent(salonId)}`, { signal: controller.signal })
        if (!response.ok) throw new Error()
        const { services }: { services: Treatment[] } = await response.json()
        setServices(services.filter(service => service.active &&
          (!service.employee_ids.length || service.employee_ids.includes(slot.employeeId))))
      } catch {
        if (!controller.signal.aborted) setLoadError('Behandelingen laden is mislukt. Open het tijdvak opnieuw om het nog eens te proberen.')
      }
    }
    void loadServices()
    return () => controller.abort()
  }, [salonId, slot.employeeId])

  return (
    <dialog ref={dialog} onClose={onClose} onCancel={event => { if (saving) event.preventDefault() }}
      className={styles.dialog} aria-labelledby="new-appointment-title">
      <header>
        <h2 id="new-appointment-title"><Translated value={"Nieuwe afspraak"} /></h2>
        <button type="button" disabled={saving} className={styles.icon} aria-label="Sluiten" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </header>
      <dl>
        <div><dt><Translated value={"Datum"} /></dt><dd>{dateLabel.format(calendarDate(slot.date))}</dd></div>
        <div><dt><Translated value={"Tijd"} /></dt><dd>{slot.time}</dd></div>
        <div><dt><Translated value={"Medewerker"} /></dt><dd>{slot.employeeName}</dd></div>
      </dl>
      <form className={styles.edit} onSubmit={async event => {
        event.preventDefault()
        if (saving || !services?.length) return
        const fields = new FormData(event.currentTarget)
        setSaving(true)
        setError('')
        try {
          const response = await apiFetch('/api/bookings', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              manual: true, salon_id: salonId, employee_id: slot.employeeId,
              date: slot.date, time: slot.time, service_ids: [fields.get('service')],
              customer_name: fields.get('name'), customer_email: fields.get('email'),
              notes: fields.get('notes'),
            }),
          })
          const result = await response.json()
          if (!response.ok) {
            setError(result.error || 'De afspraak kon niet worden opgeslagen.')
            return
          }
          onCreated(result.booking, result.booking.emailed)
          dialog.current?.close()
        } catch {
          setError('Verbinding verbroken. Controleer de agenda voordat je opnieuw boekt.')
        } finally {
          setSaving(false)
        }
      }}>
        <label><Translated value={"Behandeling"} />
          <select name="service" required defaultValue="" disabled={saving || !services?.length}>
            <option value="" disabled>{services ? 'Kies een behandeling' : 'Behandelingen laden…'}</option>
            {services?.map(service => <option key={service.id} value={service.id}>{service.name} · {service.duration} <Translated value={"min"} /></option>)}
          </select>
        </label>
        {loadError ? <p role="alert">{loadError}</p> : services?.length === 0 &&
          <p role="status"><Translated value={"Er zijn geen actieve behandelingen voor deze medewerker."} /></p>}
        <label><Translated value={"Klantnaam"} /><input name="name" required maxLength={150} autoComplete="off" disabled={saving} /></label>
        <label><Translated value={"E-mail"} /><input name="email" type="email" maxLength={254} placeholder="Optioneel" disabled={saving} /></label>
        <p className={styles.formHint}><Translated value={"Vul een e-mailadres in om de klant een bevestiging te sturen."} /></p>
        <label><Translated value={"Opmerking"} /><textarea name="notes" rows={2} maxLength={2000} placeholder="Optioneel" disabled={saving} /></label>
        {error && <p role="alert">{error}</p>}
        <button disabled={saving || !services?.length}>{saving ? 'Opslaan…' : 'Afspraak opslaan'}</button>
      </form>
    </dialog>
  )
}
