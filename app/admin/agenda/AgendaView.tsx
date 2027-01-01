'use client'

import { apiFetch } from '@/services/http'
import { useEffect, useState } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { showLiveToast } from '@/components/LiveToast'
import { loadOpeningHours } from '@/services/workspace'
import { subscribeToWorkspace } from '@/services/realtime'
import type { Closure, OpeningDay } from '@/lib/salonSettings'
import { bookingService } from '@/services/bookingService'
import NewAppointment, { type AppointmentSlot } from './NewAppointment'
import { offsetDays, startOfAgendaWeek } from './agendaDate'
import AgendaBoard, { type AgendaBooking, type AgendaEmployee } from './AgendaBoard'
import type { ExternalBlock } from '@/lib/calendar/busy'

async function fetchStaff(salonId: string): Promise<AgendaEmployee[]> {
  const response = await apiFetch(`/api/employees?salon_id=${encodeURIComponent(salonId)}`, { cache: 'no-store' })
  if (!response.ok) throw new Error('Medewerkers konden niet worden geladen')
  return (await response.json()).employees
}

function fetchWeek([, salonId, week]: readonly [string, string, string]): Promise<AgendaBooking[]> {
  return bookingService.getAllBookings(salonId, week)
}

const neighborOptions = {
  revalidateIfStale: false, revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false,
}

export default function AgendaView({ salonId, initialDay, initialBookings, initialEmployees, initialExternalBusy, canImport, openingHours, closures }: {
  salonId: string
  initialDay: string
  initialBookings: AgendaBooking[] | null
  initialEmployees: AgendaEmployee[] | null
  initialExternalBusy: ExternalBlock[] | null
  canImport: boolean
  openingHours: OpeningDay[]
  closures: Closure[]
}) {
  const [selected, setSelected] = useState(initialDay)
  const [preload, setPreload] = useState(false)
  const [slot, setSlot] = useState<AppointmentSlot | null>(null)
  const week = startOfAgendaWeek(selected)
  const { mutate: refreshCache } = useSWRConfig()
  const { data: bookings, error: bookingError, mutate: updateBookings } = useSWR(
    ['agenda', salonId, week] as const, fetchWeek,
    { fallbackData: week === startOfAgendaWeek(initialDay) ? initialBookings ?? undefined : undefined },
  )
  const { data: employees, error: staffError, mutate: refreshStaff } = useSWR(
    ['staff', salonId] as const, () => fetchStaff(salonId), { fallbackData: initialEmployees ?? undefined },
  )
  const { data: preferences } = useSWR(['agenda-hours', salonId] as const, () => loadOpeningHours(salonId),
    { fallbackData: { opening_hours: openingHours, closures } },
  )
  const { data: externalBusy, error: externalError } = useSWR<ExternalBlock[]>(['external-busy', salonId, week], async () => {
    const response = await apiFetch(`/api/calendar/busy?${new URLSearchParams({ salon: salonId, week })}`)
    if (!response.ok) throw new Error('Externe agenda kon niet worden geladen.')
    return (await response.json()).blocks
  }, { fallbackData: week === startOfAgendaWeek(initialDay) ? initialExternalBusy ?? undefined : undefined, refreshInterval: 60_000 })

  useEffect(() => {
    const timer = setTimeout(() => setPreload(true), 500)
    return () => clearTimeout(timer)
  }, [])

  useSWR(preload ? ['agenda', salonId, offsetDays(week, -7)] as const : null, fetchWeek, neighborOptions)
  useSWR(preload ? ['agenda', salonId, offsetDays(week, 7)] as const : null, fetchWeek, neighborOptions)

  useEffect(() => {
    let lastCreatedId: string | undefined
    const scope = { salonId }

    function refreshWeeks() {
      void refreshCache(key => Array.isArray(key) && key[0] === 'agenda' && key[1] === salonId)
    }

    return subscribeToWorkspace('agenda-' + salonId, [
      { collection: 'appointments', scope, onChange: change => {
        if (change.kind === 'created' && change.id !== lastCreatedId) {
          lastCreatedId = change.id
          const name = change.customerName
          showLiveToast('Nieuwe afspraak', name ? name + ' heeft geboekt' : 'Een klant heeft een afspraak gemaakt', '📅')
        }
        if (change.kind === 'updated') showLiveToast('Agenda bijgewerkt', 'Een boeking is gewijzigd', '📅')
        refreshWeeks()
      } },
      { collection: 'staff', scope, onChange: () => { void refreshStaff() } },
    ], () => {
      refreshWeeks()
      void refreshStaff()
    })
  }, [salonId, refreshCache, refreshStaff])

  const status = bookingError || staffError || externalError ? 'De agenda kon niet volledig worden bijgewerkt.'
    : !bookings || !employees || !externalBusy ? 'Agenda laden…' : undefined

  return (
    <>
      <AgendaBoard
        onCreate={setSlot}
        bookings={bookings ?? []}
        employees={employees ?? []}
        externalBusy={externalBusy ?? []}
        canImport={canImport}
        selected={selected}
        onSelect={setSelected}
        openingHours={preferences?.opening_hours ?? openingHours}
        closures={preferences?.closures ?? closures}
        onSave={async (id, status, tip) => {
          try {
            const response = await apiFetch('/api/bookings', {
              method: 'PUT', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id, salon_id: salonId, status, tip }),
            })
            if (!response.ok) return false
            const { booking, emailed } = await response.json()
            void updateBookings(current => (current ?? bookings ?? []).map(item =>
              item.id === id ? { ...item, status: booking.status, tip: booking.tip } : item,
            ), { revalidate: false })
            if (emailed === false) showLiveToast('Afspraak bijgewerkt', 'De klant heeft geen e-mail ontvangen.', '✉️')
            return true
          } catch {
            return false
          }
        }}
        status={status}
      />
      {slot && <NewAppointment salonId={salonId} slot={slot} onClose={() => setSlot(null)}
        onCreated={(booking, emailed) => {
          void updateBookings(current => [...(current ?? bookings ?? []).filter(item => item.id !== booking.id), booking],
            { revalidate: false })
          if (booking.customer_email && !emailed) {
            showLiveToast('Afspraak toegevoegd', 'De bevestigingsmail kon niet worden verstuurd.', '✉️')
          }
        }} />}
    </>
  )
}
