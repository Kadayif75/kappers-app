import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { activeAccessGrant, hasActiveSubscription, type AccessGrant } from '@/lib/subscription'
import { PageHeading } from '../../../StudioUi'
import BookingPause from '../../BookingPause'
import ManagementForm from '../../ManagementForm'
import { isPlatformId, platformAccount, platformAdminDatabase, primarySalonOwner } from '../../platformData'
import { billingStatus, platformDate } from '../../billing'
import { deletePlatformSalon, updatePlatformSalon } from '../../actions'
import { salonDiagnostics } from '../../salonDiagnostics'
import { BookingDiagnosis, SalonAdministration, SalonSetup } from '../../SalonOperations'
import SupportNotes from '../../SupportNotes'
import PlatformPending from '../../PlatformPending'
import styles from '../../platform.module.css'

export const metadata = { title: 'Salonbeheer | BARBR' }

type AdminClient = Awaited<ReturnType<typeof platformAdminDatabase>>
type SalonBookingSettings = {
  address: string
  booking_enabled: boolean
  platform_booking_paused: boolean
  requires_subscription: boolean
} | null

export default async function PlatformSalonPage({ params }: { params: Promise<{ salonId: string }> }) {
  const [db, { salonId }] = await Promise.all([platformAdminDatabase(), params])
  if (!isPlatformId(salonId)) notFound()
  const lookup = await db.from('salons')
    .select('id,name,slug,platform_archived_at,phone_number,country,kvk_number,kapper_salon_settings(address,booking_enabled,platform_booking_paused,requires_subscription),salon_managers(user_id,created_at)')
    .eq('id', salonId).eq('salon_managers.role', 'owner').maybeSingle().returns<{
      id: string; name: string; slug: string; platform_archived_at: string | null
      phone_number: string | null; country: string | null; kvk_number: string | null
      kapper_salon_settings: SalonBookingSettings
      salon_managers: { user_id: string; created_at: string }[]
    }>().throwOnError()
  if (!lookup.data) notFound()
  const salon = lookup.data
  const settings = salon.kapper_salon_settings
  const ownerId = primarySalonOwner(salon.salon_managers)
  const archived = Boolean(salon.platform_archived_at)
  const base = '/admin/platform/salons/' + salon.id
  const diagnosis = salonDiagnostics(db, salon.id, !archived && settings?.booking_enabled !== false && !settings?.platform_booking_paused)
  return <div className={styles.workspace}>
    <Link href="/admin/platform?tab=salons" prefetch={false} className={styles.back}><Translated value={"← Terug naar platformbeheer"} /></Link>
    <PageHeading title={salon.name} description={archived ? 'Gearchiveerde vestiging' : 'Dossier van de vestiging'}
      action={<Link className="button button-primary" href={base + '/afspraken'} prefetch={false}>Afspraken beheren</Link>} />
    <nav className={styles.dossierNav} aria-label="Salondossier">
      {Object.entries({ boekingsdiagnose: 'Diagnose', team: 'Team', behandelingen: 'Behandelingen',
        openingstijden: 'Openingstijden', widget: 'Widget', support: 'Support', beheer: 'Vestigingsbeheer' })
        .map(([id, label]) => <a key={id} className="button" href={'#' + id}>{label}</a>)}
    </nav>
    <Suspense fallback={<PlatformPending id="boekingsdiagnose" label="Boekbaarheid controleren…" />}>
      <SalonBookingDiagnosis salonId={salon.id} diagnosis={diagnosis} archived={archived} settings={settings} owner={Boolean(ownerId)} />
    </Suspense>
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
      <section className="panel" id="boekingsinstelling">
        <h2><Translated value={"Online boeken"} /></h2>
        <dl className={styles.fields}>
          <div><dt><Translated value={"Instelling van de salon"} /></dt><dd>{settings?.booking_enabled === false ? 'Uitgeschakeld' : 'Ingeschakeld'}</dd></div>
          <div><dt><Translated value={"Platformpauze"} /></dt><dd>{settings?.platform_booking_paused ? 'Gepauzeerd' : 'Geen pauze'}</dd></div>
        </dl>
        <BookingPause salonId={salon.id} paused={settings?.platform_booking_paused === true} />
      </section>
      <Suspense fallback={<PlatformPending label="Activiteit laden…" />}>
        <SalonActivity db={db} salonId={salon.id} />
      </Suspense>
      <Suspense fallback={<PlatformPending id="eigenaars" label="Eigenaar en toegang laden…" />}>
        <SalonOwnership db={db} ownerId={ownerId} slug={salon.slug} exportPath={base + '/export'} />
      </Suspense>
    </div>
    <Suspense fallback={<PlatformPending label="Team en boekingsinstellingen laden…" />}>
      <SalonSetupDetails salonId={salon.id} diagnosis={diagnosis} />
    </Suspense>
    <Suspense fallback={<PlatformPending id="support" label="Supportnotities laden…" />}>
      <SupportNotes db={db} kind="salon" id={salon.id} />
    </Suspense>
    <SalonAdministration salonId={salon.id} archived={archived} ownerId={ownerId} canTransfer={salon.salon_managers.length <= 1} />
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

async function SalonBookingDiagnosis({ salonId, diagnosis, archived, settings, owner }: {
  salonId: string; diagnosis: ReturnType<typeof salonDiagnostics>; archived: boolean; settings: SalonBookingSettings; owner: boolean
}) {
  return <BookingDiagnosis salonId={salonId} diagnosis={await diagnosis} archived={archived} settings={settings} owner={owner} />
}

async function SalonSetupDetails({ salonId, diagnosis }: { salonId: string; diagnosis: ReturnType<typeof salonDiagnostics> }) {
  return <SalonSetup salonId={salonId} diagnosis={await diagnosis} />
}

async function SalonActivity({ db, salonId }: { db: AdminClient; salonId: string }) {
  const [bookings, employees, services] = await Promise.all([
    db.from('bookings').select('id', { head: true, count: 'exact' }).eq('salon_id', salonId).throwOnError(),
    db.from('employees').select('id', { head: true, count: 'exact' }).eq('salon_id', salonId).eq('is_active', true).throwOnError(),
    db.from('services').select('id', { head: true, count: 'exact' }).eq('salon_id', salonId).throwOnError(),
  ])
  return <section className="panel">
    <h2><Translated value={"Activiteit"} /></h2>
    <dl className={styles.fields}>
      <div><dt><Translated value={"Actieve medewerkers"} /></dt><dd>{employees.count}</dd></div>
      <div><dt><Translated value={"Behandelingen"} /></dt><dd>{services.count}</dd></div>
      <div><dt><Translated value={"Afspraken"} /></dt><dd>{bookings.count}</dd></div>
    </dl>
  </section>
}

async function SalonOwnership({ db, ownerId, slug, exportPath }: {
  db: AdminClient; ownerId?: string; slug: string; exportPath: string
}) {
  const [ownerProfile, ownerBilling, ownerGrant] = ownerId ? await Promise.all([
    db.auth.admin.getUserById(ownerId),
    db.from('kapper_billing').select('status,stripe_subscription').eq('owner_id', ownerId)
      .maybeSingle<{ status: string | null; stripe_subscription: string | null }>().throwOnError(),
    db.from('barbr_account_access_grants').select('expires_at,barbers,locations').eq('owner_id', ownerId)
      .maybeSingle<AccessGrant>().throwOnError(),
  ]) : [null, null, null]
  const owner = ownerProfile?.data?.user ? platformAccount(ownerProfile.data.user) : null
  const grant = activeAccessGrant({ status: null, accessGrant: ownerGrant?.data })
  const paid = ownerBilling?.data
  return <section className="panel" id="eigenaars">
    <h2>Eigenaar en toegang</h2>
    {!ownerId && <p className={styles.secondaryText}>Er is geen eigenaar gevonden in de salonrollen.</p>}
    {ownerId && <dl className={styles.fields}>
      <div><dt>Eigenaar</dt><dd>{owner?.name || owner?.email || 'Gekoppeld account'}{owner?.name && owner.email && <small className={styles.secondaryText}>{owner.email}</small>}</dd></div>
      <div><dt>Toegang</dt><dd>{!hasActiveSubscription(paid?.status) && grant ? 'Gratis tot ' + platformDate(grant.expires_at)
        : billingStatus(paid ? { status: paid.status, linked: Boolean(paid.stripe_subscription) } : null)}</dd></div>
    </dl>}
    <div className={styles.manageActions}>
      <Link className="button" href={'/' + encodeURIComponent(slug)} prefetch={false}><Translated value={"Boekingspagina"} /></Link>
      {ownerId && <Link className="button" href={'/admin/platform/accounts/' + ownerId} prefetch={false}><Translated value={"Account van eigenaar"} /></Link>}
      {ownerId && <Link className="button" href={'/admin/platform/abonnementen/' + ownerId} prefetch={false}><Translated value="Abonnement beheren" /></Link>}
      <a className="button" href={exportPath} download>Salongegevens exporteren</a>
    </div>
  </section>
}
