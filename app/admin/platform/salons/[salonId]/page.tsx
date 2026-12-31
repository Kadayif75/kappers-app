import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeading } from '../../../StudioUi'
import BookingPause from '../../BookingPause'
import ManagementForm from '../../ManagementForm'
import { isPlatformId, platformAdminDatabase } from '../../platformData'
import { deletePlatformSalon, updatePlatformSalon } from '../../actions'
import styles from '../../platform.module.css'

export const metadata = { title: 'Salonbeheer | BARBR' }

export default async function PlatformSalonPage({ params }: { params: Promise<{ salonId: string }> }) {
  const db = await platformAdminDatabase()
  const { salonId } = await params
  if (!isPlatformId(salonId)) notFound()
  const lookup = await db.from('salons')
    .select('id,name,slug,owner_id,phone_number,country,kvk_number,kapper_salon_settings(address,booking_enabled,platform_booking_paused)')
    .eq('id', salonId).maybeSingle().returns<{
      id: string; name: string; slug: string; owner_id: string | null
      phone_number: string | null; country: string | null; kvk_number: string | null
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
    <Link href="/admin/platform" className={styles.back}><Translated value={"← Terug naar platformbeheer"} /></Link>
    <PageHeading title={salon.name} description="Salongegevens en online boekingen beheren." />
    <div className={styles.detailGrid}>
      <section className="panel">
        <h2><Translated value={"Salongegevens"} /></h2>
        <ManagementForm action={updatePlatformSalon.bind(null, salon.id)} label="Gegevens opslaan">
          <label><Translated value={"Salonnaam"} /> <input name="name" defaultValue={salon.name} maxLength={100} required /></label>
          <label><Translated value={"Adres"} /> <input name="address" defaultValue={settings?.address ?? ''} maxLength={180} /></label>
          <label><Translated value="Landcode" /> <input name="country" defaultValue={salon.country || 'NL'} minLength={2} maxLength={2} required /></label>
          <label><Translated value="Telefoonnummer" /> <input type="tel" name="phone" defaultValue={salon.phone_number ?? ''} maxLength={40} /></label>
          <label><Translated value="Bedrijfsregistratienummer" /> <input name="registration" defaultValue={salon.kvk_number ?? ''} maxLength={32} /></label>
        </ManagementForm>
      </section>
      <section className="panel">
        <h2><Translated value={"Online boeken"} /></h2>
        <dl className={styles.fields}>
          <div><dt><Translated value={"Instelling van de salon"} /></dt><dd>{settings?.booking_enabled === false ? 'Uitgeschakeld' : 'Ingeschakeld'}</dd></div>
          <div><dt><Translated value={"Platformpauze"} /></dt><dd>{settings?.platform_booking_paused ? 'Gepauzeerd' : 'Geen pauze'}</dd></div>
        </dl>
        <BookingPause salonId={salon.id} paused={settings?.platform_booking_paused === true} />
      </section>
      <section className="panel">
        <h2><Translated value={"Activiteit"} /></h2>
        <dl className={styles.fields}>
          <div><dt><Translated value={"Actieve medewerkers"} /></dt><dd>{employees.count}</dd></div>
          <div><dt><Translated value={"Behandelingen"} /></dt><dd>{services.count}</dd></div>
          <div><dt><Translated value={"Afspraken"} /></dt><dd>{bookings.count}</dd></div>
        </dl>
      </section>
      <section className="panel">
        <h2><Translated value={"Gekoppelde pagina’s"} /></h2>
        <div className={styles.manageActions}>
          <Link className="button" href={'/' + encodeURIComponent(salon.slug)}><Translated value={"Boekingspagina"} /></Link>
          {salon.owner_id && <Link className="button" href={'/admin/platform/accounts/' + salon.owner_id}><Translated value={"Account van eigenaar"} /></Link>}
          {salon.owner_id && <Link className="button" href={'/admin/platform/abonnementen/' + salon.owner_id}><Translated value="Abonnement beheren" /></Link>}
        </div>
      </section>
    </div>
    <section className="panel" aria-labelledby="delete-platform-salon">
      <h2 id="delete-platform-salon"><Translated value="Salon verwijderen" /></h2>
      <details className={styles.confirm}>
        <summary><Translated value="Definitief verwijderen" /></summary>
        <ManagementForm action={deletePlatformSalon.bind(null, salon.id)} label="Salon definitief verwijderen" destructive>
          <p>Hiermee verwijder je deze vestiging met de afspraken, het team en het kasboek van die vestiging. Het account en een eventueel Stripe-abonnement blijven bestaan.</p>
          <label>Typ <strong>{salon.name}</strong> ter bevestiging <input name="confirmation" maxLength={150} autoComplete="off" required /></label>
        </ManagementForm>
      </details>
    </section>
  </div>
}
