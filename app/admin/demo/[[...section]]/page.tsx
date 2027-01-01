import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { hasSubscriptionAccess } from '@/lib/subscription'
import { management } from '@/lib/supabase/management'
import { adminRoutes, demoHome, demoPageForPath } from '../../adminRoutes'
import { calendarDate, dayKey, salonDay } from '../../agenda/agendaDate'
import Insights from '../../inzichten/Insights'
import { normalizeBookings } from '../../inzichten/report'
import Customers from '../../klanten/Customers'
import { customerDirectory } from '../../klanten/customerDirectory'
import DemoAgenda from '../DemoAgenda'
import DemoOverview from '../DemoOverview'
import DemoSections from '../DemoSections'
import { demoBookings } from '../data'
import BookingChecklist from '../../dashboard/BookingChecklist'

export const metadata = { title: 'Demo | BARBR' }

export default async function DemoPage({ params, searchParams }: {
  params: Promise<{ section?: string[] }>
  searchParams: Promise<{ date?: string }>
}) {
  const [{ section }, { date }, { billing, name, salon }] = await Promise.all([params, searchParams, management()])
  const page = demoPageForPath(section?.length ? `${demoHome}/${section.join('/')}` : demoHome)
  if (!page) notFound()
  if (page === 'Boekingspagina' && salon) redirect(adminRoutes.Boekingspagina)
  if (hasSubscriptionAccess(billing)) redirect(salon ? adminRoutes[page] : '/admin/dashboard')

  const now = new Date()
  const today = salonDay(now)
  const bookings = demoBookings(now)
  const parsedDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? calendarDate(date) : null
  const agendaDate = parsedDate && Number.isFinite(parsedDate.getTime()) && dayKey(parsedDate) === date ? date : today

  return <>
    {page === 'Overzicht' ? <DemoOverview today={today} bookings={bookings} name={name} initialTime={now.getTime()}
      checklist={<Suspense key={salon?.id}><BookingChecklist /></Suspense>} />
      : page === 'Agenda' ? <DemoAgenda key={agendaDate} date={agendaDate} bookings={bookings} />
      : page === 'Klanten' ? <Customers customers={customerDirectory(bookings)} />
      : page === 'Inzichten' ? <Insights today={today} bookings={normalizeBookings(bookings)} />
      : <DemoSections section={page} bookings={bookings} today={today} />}
  </>
}
