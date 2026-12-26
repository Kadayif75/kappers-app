'use client'

import { useState } from 'react'
import { demoSalonName } from '../adminRoutes'
import Overview from '../dashboard/Overview'
import { summarize } from '../dashboard/overviewData'
import { demoEmployees, type DemoBooking } from './data'

export default function DemoOverview({ today, bookings, name, initialTime }: {
  today: string; bookings: DemoBooking[]; name: string; initialTime: number
}) {
  const [date, setDate] = useState(today)
  const data = summarize(bookings, demoEmployees, new Date(`${date}T12:00:00Z`), date === today ? 2 : 0)
  return <Overview demo data={data} date={date} setDate={setDate} accountName={name} salonName={demoSalonName} initialTime={initialTime} />
}
