'use client'

import { apiFetch } from '@/services/http'
import { useEffect, useState, type ReactNode } from 'react'
import useSWR from 'swr'
import { showLiveToast } from '@/components/LiveToast'
import { loadWaitingCount } from '@/services/workspace'
import { subscribeToWorkspace } from '@/services/realtime'
import Overview, { type OverviewData } from './Overview'
import { day, summarize } from './overviewData'

async function fetchOverview(salonId: string, date: Date): Promise<OverviewData> {
  const query = new URLSearchParams({ salon_id: salonId })
  const options = { cache: 'no-store' as const }
  const [bookings, employees, waiting] = await Promise.all([
    apiFetch(`/api/bookings?${query}`, options),
    apiFetch(`/api/employees?${query}`, options),
    loadWaitingCount(salonId, day.format(date)),
  ])
  if (!bookings.ok || !employees.ok) throw new Error('Dashboardgegevens niet beschikbaar')
  const [bookingResult, employeeResult] = await Promise.all([bookings.json(), employees.json()])
  return summarize(bookingResult.bookings, employeeResult.employees, date, waiting)
}

export default function LiveOverview({ salonId, initialDate, initialData, salonName, accountName, checklist }: {
  salonName: string; accountName: string; salonId: string; initialDate: string; initialData: OverviewData | null
  checklist?: ReactNode
}) {
  const initialDay = day.format(new Date(initialDate))
  const [selected, setSelected] = useState(initialDay)
  const date = new Date(selected + 'T12:00:00Z')
  const { data, error, mutate } = useSWR(
    ['overview', salonId, selected], () => fetchOverview(salonId, date), { fallbackData: selected === initialDay ? initialData ?? undefined : undefined },
  )

  useEffect(() => {
    return subscribeToWorkspace('overview-' + salonId, [{
      collection: 'appointments', scope: { salonId },
      onChange: change => {
        if (change.kind === 'created') {
          const name = change.customerName
          showLiveToast('Nieuwe afspraak', name ? name + ' heeft geboekt' : 'Een klant heeft een afspraak gemaakt', '📅')
        }
        void mutate()
      },
    }], () => { void mutate() })
  }, [salonId, mutate])

  return <Overview date={selected} setDate={setSelected} accountName={accountName} salonName={salonName}
    initialTime={Date.parse(initialDate)} checklist={checklist}
    data={data ?? summarize([], [], date)}
    status={error ? 'De overzichtsgegevens konden niet worden bijgewerkt.' : data ? undefined : 'Overzicht laden…'}
  />
}
