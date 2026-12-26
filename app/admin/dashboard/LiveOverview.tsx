'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { showLiveToast } from '@/components/LiveToast'
import { createClient } from '@/lib/supabase/client'
import Overview, { type OverviewData } from './Overview'
import { day, summarize } from './overviewData'

async function fetchOverview(salonId: string, date: Date): Promise<OverviewData> {
  const db = createClient()

  const query = new URLSearchParams({ salon_id: salonId })
  const options = { cache: 'no-store' as const }
  const [bookings, employees, waiting] = await Promise.all([
    fetch(`/api/bookings?${query}`, options),
    fetch(`/api/employees?${query}`, options),
    db.from('waitlist').select('id', { count: 'exact', head: true })
      .eq('salon_id', salonId).eq('day', day.format(date)).is('served_at', null).throwOnError(),
  ])
  if (!bookings.ok || !employees.ok) throw new Error('Dashboardgegevens niet beschikbaar')
  const [bookingResult, employeeResult] = await Promise.all([bookings.json(), employees.json()])
  return summarize(bookingResult.bookings, employeeResult.employees, date, waiting.count ?? 0)
}

export default function LiveOverview({ salonId, initialDate, initialData, salonName, accountName }: {
  salonName: string; accountName: string; salonId: string; initialDate: string; initialData: OverviewData | null
}) {
  const initialDay = day.format(new Date(initialDate))
  const [selected, setSelected] = useState(initialDay)
  const date = new Date(selected + 'T12:00:00Z')
  const { data, error, mutate } = useSWR(
    ['overview', salonId, selected], () => fetchOverview(salonId, date), { fallbackData: selected === initialDay ? initialData ?? undefined : undefined },
  )

  useEffect(() => {
    const supabase = createClient()
    let connected = false
    const channel = supabase
      .channel(`overview-${salonId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `salon_id=eq.${salonId}` }, payload => {
        if (payload.eventType === 'INSERT') {
          const name = payload.new.customer_name
          showLiveToast('Nieuwe afspraak', name ? `${name} heeft geboekt` : 'Een klant heeft een afspraak gemaakt', '📅')
        }
        void mutate()
      })
      .subscribe(state => {
        if (state !== 'SUBSCRIBED') return
        if (connected) void mutate()
        connected = true
      })
    return () => { void supabase.removeChannel(channel) }
  }, [salonId, mutate])

  return <Overview date={selected} setDate={setSelected} accountName={accountName} salonName={salonName}
    initialTime={Date.parse(initialDate)}
    data={data ?? summarize([], [], date)}
    status={error ? 'De overzichtsgegevens konden niet worden bijgewerkt.' : data ? undefined : 'Overzicht laden…'}
  />
}
