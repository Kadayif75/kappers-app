'use client'

import { useState } from 'react'
import AgendaBoard from '../agenda/AgendaBoard'
import { demoEmployees, demoOpeningHours, type DemoBooking } from './data'

export default function DemoAgenda({ date, bookings }: { date: string; bookings: DemoBooking[] }) {
  const [selected, setSelected] = useState(date)
  return <AgendaBoard bookings={bookings} employees={demoEmployees} selected={selected}
    onSelect={setSelected} openingHours={demoOpeningHours} closures={[]} />
}
