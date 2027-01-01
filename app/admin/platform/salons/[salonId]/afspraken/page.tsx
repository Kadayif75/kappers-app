import Link from 'next/link'
import { notFound } from 'next/navigation'
import { clock, salonDay, salonMinute } from '@/app/admin/agenda/agendaDate'
import { PageHeading } from '../../../../StudioUi'
import { platformDateTime } from '../../../billing'
import ManagementForm from '../../../ManagementForm'
import { isPlatformId, platformAdminDatabase } from '../../../platformData'
import { managePlatformBooking } from '../../../supportActions'
import styles from '../../../platform.module.css'

export const metadata = { title: 'Afspraken beheren | BARBR' }

const pageSize = 25
const statuses: Record<string, string> = { confirmed: 'Bevestigd', cancelled: 'Geannuleerd', completed: 'Afgerond', no_show: 'Niet verschenen' }

export default async function PlatformBookings({ params, searchParams }: {
  params: Promise<{ salonId: string }>; searchParams: Promise<{ period?: string; page?: string }>
}) {
  const db = await platformAdminDatabase()
  const [{ salonId }, { period, page }] = await Promise.all([params, searchParams])
  if (!isPlatformId(salonId)) notFound()
  const upcoming = period !== 'historie'
  const currentPage = typeof page === 'string' && /^[1-9]\d{0,3}$/.test(page) ? Number(page) : 1
  const offset = (currentPage - 1) * pageSize
  const now = new Date().toISOString()
  const rows = db.from('bookings').select('id,customer_name,service_names,booking_time,status,employees(name)')
    .eq('salon_id', salonId)
  const [salon, bookings] = await Promise.all([
    db.from('salons').select('name').eq('id', salonId).maybeSingle().throwOnError(),
    (upcoming ? rows.gte('booking_time', now) : rows.lt('booking_time', now))
      .order('booking_time', { ascending: upcoming }).order('id').range(offset, offset + pageSize)
      .returns<{ id: number; customer_name: string; service_names: string | null; booking_time: string; status: string | null;
        employees: { name: string } | null }[]>().throwOnError(),
  ])
  if (!salon.data) notFound()
  const base = '/admin/platform/salons/' + salonId
  const pageLink = (n: number) => base + '/afspraken?period=' + (upcoming ? 'komend' : 'historie') + '&page=' + n
  return <div className={styles.workspace}>
    <Link href={base} className={styles.back}>← Terug naar salondossier</Link>
    <PageHeading title="Afspraken beheren" description={salon.data.name} />
    <nav className={styles.dossierNav} aria-label="Afspraakperiode">
      <Link href={base + '/afspraken'} className="button" aria-current={upcoming ? 'page' : undefined}>Komende afspraken</Link>
      <Link href={base + '/afspraken?period=historie'} className="button" aria-current={!upcoming ? 'page' : undefined}>Geschiedenis</Link>
    </nav>
    <section className="panel">
      {bookings.data.slice(0, pageSize).map(booking => {
        const action = managePlatformBooking.bind(null, salonId, String(booking.id))
        const appointment = new Date(booking.booking_time)
        const editable = upcoming && booking.status === 'confirmed'
        return <details className={styles.confirm} key={booking.id}>
          <summary>{platformDateTime(booking.booking_time)} · {booking.customer_name} · {statuses[booking.status ?? ''] ?? 'Onbekend'}</summary>
          <p className={styles.secondaryText}>{[booking.service_names, booking.employees?.name].filter(Boolean).join(' · ') || 'Geen behandeling of medewerker vermeld'}</p>
          {editable && <div className={styles.detailGrid}>
            <ManagementForm action={action} operation="move" label="Afspraak verplaatsen">
              <div className={styles.formColumns}>
                <label>Nieuwe datum <input name="date" type="date" min={salonDay(new Date(now))} defaultValue={salonDay(appointment)} required /></label>
                <label>Nieuwe tijd <input name="time" type="time" step={900} defaultValue={clock(salonMinute(appointment))} required /></label>
              </div>
              <label>Interne reden <input name="reason" maxLength={200} required /></label>
              <label className={styles.check}><input name="confirmed" type="checkbox" required /> Ik bevestig de verplaatsing en klantmelding.</label>
            </ManagementForm>
            <ManagementForm action={action} operation="cancel" label="Afspraak annuleren" destructive>
              <label>Interne reden <input name="reason" maxLength={200} required /></label>
              <label className={styles.check}><input name="confirmed" type="checkbox" required /> Ik bevestig de annulering en klantmelding.</label>
            </ManagementForm>
          </div>}
        </details>
      })}
      {!bookings.data.length && <p className={styles.empty}>Er zijn geen afspraken in deze periode.</p>}
      <div className={styles.pagination}>
        {currentPage > 1 && <Link className="button" href={pageLink(currentPage - 1)}>Vorige</Link>}
        {bookings.data.length > pageSize && <Link className="button" href={pageLink(currentPage + 1)}>Volgende</Link>}
      </div>
    </section>
  </div>
}
