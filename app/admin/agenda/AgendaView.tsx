'use client'

import { useEffect, useState } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { showLiveToast } from '@/components/LiveToast'
import { createClient } from '@/lib/supabase/client'
import type { Closure, OpeningDay } from '@/lib/salonSettings'
import { bookingService } from '@/services/bookingService'
import NewAppointment, { type AppointmentSlot } from './NewAppointment'
import { offsetDays, startOfAgendaWeek } from './agendaDate'
import AgendaBoard, { type AgendaBooking, type AgendaEmployee } from './AgendaBoard'

async function fetchStaff(salonId: string): Promise<AgendaEmployee[]> {
  const response = await fetch('/api/employees?salon_id=' + encodeURIComponent(salonId), { cache: 'no-store' })
  if (!response.ok) throw new Error('Medewerkers konden niet worden geladen')
  return (await response.json()).employees
}

function fetchWeek([, salonId, week]: readonly [string, string, string]): Promise<AgendaBooking[]> {
  return bookingService.getAllBookings(salonId, week)
}

const neighborOptions = {
  revalidateIfStale: false, revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false,
}

export default function AgendaView({ salonId, initialDay, initialBookings, initialEmployees, openingHours, closures }: {
  salonId: string
  initialDay: string
  initialBookings: AgendaBooking[] | null
  initialEmployees: AgendaEmployee[] | null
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
  const { data: preferences } = useSWR(['agenda-hours', salonId] as const, async () => {
    const { data } = await createClient().from('salon_preferences').select('opening_hours,closures')
      .eq('salon_id', salonId).single().throwOnError()
    return data as { opening_hours: OpeningDay[]; closures: Closure[] }
  }, { fallbackData: { opening_hours: openingHours, closures } })

  useEffect(() => {
    const timer = setTimeout(() => setPreload(true), 500)
    return () => clearTimeout(timer)
  }, [])

  useSWR(preload ? ['agenda', salonId, offsetDays(week, -7)] as const : null, fetchWeek, neighborOptions)
  useSWR(preload ? ['agenda', salonId, offsetDays(week, 7)] as const : null, fetchWeek, neighborOptions)

  useEffect(() => {
    const supabase = createClient()
    let lastCreatedId: unknown
    let connected = false

    function refreshWeeks() {
      void refreshCache(key => Array.isArray(key) && key[0] === 'agenda' && key[1] === salonId)
    }

    const channel = supabase
      .channel(`agenda-${salonId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `salon_id=eq.${salonId}` }, change => {
        if (change.eventType === 'INSERT' && change.new.id !== lastCreatedId) {
          lastCreatedId = change.new.id
          const name = change.new.customer_name
          showLiveToast('Nieuwe afspraak', typeof name === 'string' && name ? `${name} heeft geboekt` : 'Een klant heeft een afspraak gemaakt', '📅')
        }
        if (change.eventType === 'UPDATE') showLiveToast('Agenda bijgewerkt', 'Een boeking is gewijzigd', '📅')
        refreshWeeks()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'employees' }, change => {
        if (change.eventType === 'DELETE' || change.new.salon_id === salonId) void refreshStaff()
      })
      .subscribe(state => {
        if (state !== 'SUBSCRIBED') return
        if (connected) {
          refreshWeeks()
          void refreshStaff()
        }
        connected = true
      })

    return () => { void supabase.removeChannel(channel) }
  }, [salonId, refreshCache, refreshStaff])

  const status = bookingError || staffError ? 'De agenda kon niet volledig worden bijgewerkt.'
    : !bookings || !employees ? 'Agenda laden…' : undefined

  return (
    <>
      <AgendaBoard
        onCreate={setSlot}
        bookings={bookings ?? []}
        employees={employees ?? []}
        selected={selected}
        onSelect={setSelected}
        openingHours={preferences?.opening_hours ?? openingHours}
        closures={preferences?.closures ?? closures}
        onSave={async (id, status, tip) => {
          try {
            const response = await fetch('/api/bookings', {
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
