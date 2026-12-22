import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeading } from '../../../StudioUi'
import BookingPause from '../../BookingPause'
import ManagementForm from '../../ManagementForm'
import { isPlatformId, platformAdminDatabase } from '../../platformData'
import { updatePlatformSalon } from '../../actions'
import styles from '../../platform.module.css'

export const metadata = { title: 'Salonbeheer | BARBR' }

export default async function PlatformSalonPage({ params }: { params: Promise<{ salonId: string }> }) {
  const db = await platformAdminDatabase()
  const { salonId } = await params
  if (!isPlatformId(salonId)) notFound()
  const lookup = await db.from('salons').select('id,name,slug,owner_id,kapper_salon_settings(address,booking_enabled,platform_booking_paused)')
    .eq('id', salonId).maybeSingle().returns<{
      id: string; name: string; slug: string; owner_id: string | null
      kapper_salon_settings: { address: string; booking_enabled: boolean; platform_booking_paused: boolean } | null
    }>().throwOnError()
  if (!lookup.data) notFound()
  const salon = lookup.data
  const settings = salon.kapper_salon_settings
  const [bookings, employees, services] = await Promise.all([
    db.from('bookings').select('id', { head: true, count: 'exact' }).eq('salon_id', salon.id).throwOnError(),
    db.from('employees').select('id', { head: true, count: 'exact' }).eq('salon_id', salon.id).eq('is_active', true).throwOnError(),
    db.from('services').select('id', { head: true, count: 'exact' }).eq('salon_id', salon.id).throwOnError(),
  ])
  return <div className={styles.workspace}>
    <Link href="/admin/platform" className={styles.back}>← Terug naar platformbeheer</Link>
    <PageHeading title={salon.name} description="Salongegevens en online boekingen beheren." />
    <div className={styles.detailGrid}>
      <section className="panel">
        <h2>Salongegevens</h2>
        <ManagementForm action={updatePlatformSalon.bind(null, salon.id)} label="Gegevens opslaan">
          <label>Salonnaam <input name="name" defaultValue={salon.name} maxLength={150} required /></label>
          <label>Adres <input name="address" defaultValue={settings?.address ?? ''} maxLength={250} /></label>
        </ManagementForm>
      </section>
      <section className="panel">
        <h2>Online boeken</h2>
        <dl className={styles.fields}>
          <div><dt>Instelling van de salon</dt><dd>{settings?.booking_enabled === false ? 'Uitgeschakeld' : 'Ingeschakeld'}</dd></div>
          <div><dt>Platformpauze</dt><dd>{settings?.platform_booking_paused ? 'Gepauzeerd' : 'Geen pauze'}</dd></div>
        </dl>
        <BookingPause salonId={salon.id} paused={settings?.platform_booking_paused === true} />
      </section>
      <section className="panel">
        <h2>Activiteit</h2>
        <dl className={styles.fields}>
          <div><dt>Actieve medewerkers</dt><dd>{employees.count}</dd></div>
          <div><dt>Behandelingen</dt><dd>{services.count}</dd></div>
          <div><dt>Afspraken</dt><dd>{bookings.count}</dd></div>
        </dl>
      </section>
      <section className="panel">
        <h2>Gekoppelde pagina’s</h2>
        <div className={styles.manageActions}>
          <Link className="button" href={'/' + encodeURIComponent(salon.slug)}>Boekingspagina</Link>
          {salon.owner_id && <Link className="button" href={'/admin/platform/accounts/' + salon.owner_id}>Account van eigenaar</Link>}
        </div>
      </section>
    </div>
  </div>
}
