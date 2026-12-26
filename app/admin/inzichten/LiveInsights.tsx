'use client'

import { useMemo } from 'react'
import useSWR from 'swr'
import { bookingService } from '@/services/bookingService'
import { useAdminSalon } from '../AdminSalonProvider'
import Insights from './Insights'
import { normalizeBookings, type BookingSource, type InsightBooking } from './report'

export default function LiveInsights({ today, initialBookings, canExportBarbers, canExportLocations }: {
  today: string; initialBookings: InsightBooking[] | null; canExportBarbers: boolean; canExportLocations: boolean
}) {
  const { salonId } = useAdminSalon()
  const { data, error, mutate } = useSWR<BookingSource[]>(
    ['bookings', salonId], () => bookingService.getAllBookings(salonId),
  )
  const bookings = useMemo(() => data ? normalizeBookings(data) : initialBookings, [data, initialBookings])
  return <Insights bookings={bookings} today={today} error={Boolean(error)} onRetry={() => { void mutate() }}
    canExportBarbers={canExportBarbers} canExportLocations={canExportLocations} />
}
