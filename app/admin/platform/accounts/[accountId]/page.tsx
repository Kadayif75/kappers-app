import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeading } from '../../../StudioUi'
import { managePlatformAccount } from '../../accountActions'
import { accountAccess, isPlatformId, platformAccount, platformAdminContext } from '../../platformData'
import ManagementForm from '../../ManagementForm'
import SupportNotes from '../../SupportNotes'
import { createPlatformSalon, revokePlatformSessions } from '../../supportActions'
import { platformDate } from '../../billing'
import styles from '../../platform.module.css'

export const metadata = { title: 'Accountbeheer | BARBR' }

export default async function PlatformAccountPage({ params }: { params: Promise<{ accountId: string }> }) {
  const { db, actorId } = await platformAdminContext()
  const { accountId } = await params
  if (!isPlatformId(accountId)) notFound()
  const [{ data, error }, locations] = await Promise.all([
    db.auth.admin.getUserById(accountId),
    db.from('salon_managers').select('role,salons(id,name)').eq('user_id', accountId)
      .returns<{ role: string; salons: { id: string; name: string } | null }[]>().throwOnError(),
  ])
  if (error && error.status !== 404) throw new Error('Het account kon niet worden geladen.')
  if (!data?.user) notFound()
  const user = platformAccount(data.user)
  const access = accountAccess(data.user)
  const protectedAccount = user.id === actorId || data.user.app_metadata.barbr_platform_admin === true
  const manage = managePlatformAccount.bind(null, user.id)

  return <div className={styles.workspace}>
    <Link href="/admin/platform" className={styles.back}><Translated value={"← Terug naar platformbeheer"} /></Link>
    <PageHeading title={user.name || 'Accountbeheer'} description={user.email || 'Account zonder e-mailadres'} />
    <div className={styles.detailGrid}>
      <section className="panel">
        <h2><Translated value={"Accountgegevens"} /></h2>
        <dl className={styles.fields}>
          <div><dt><Translated value={"Rol"} /></dt><dd>{user.role}</dd></div>
          <div><dt><Translated value={"Aanmeldstatus"} /></dt><dd>{access}</dd></div>
          <div><dt><Translated value={"Aangemaakt"} /></dt><dd>{platformDate(user.created_at)}</dd></div>
          <div><dt><Translated value={"Laatst ingelogd"} /></dt><dd>{platformDate(data.user.last_sign_in_at)}</dd></div>
          <div><dt>Account-ID</dt><dd><code>{accountId}</code></dd></div>
        </dl>
        <Link className="button" href={'/admin/platform/abonnementen/' + user.id}><Translated value={"Abonnement bekijken"} /></Link>
      </section>
      <section className="panel">
        <h2><Translated value={"Aanmelden en beveiliging"} /></h2>
        {protectedAccount ? <p><Translated value={"Platformbeheerders beheren hun eigen inloggegevens via hun accountinstellingen."} /></p> : <>
          {access === 'Actief' && <ManagementForm action={manage} operation="recovery" label="Stuur herstellink">
            <p><Translated value={"Stuur een persoonlijke link waarmee de gebruiker een nieuw wachtwoord kan kiezen."} /></p>
          </ManagementForm>}
          <details className={styles.confirm}>
            <summary>{access === 'Geblokkeerd' ? 'Toegang herstellen' : 'Aanmeldingen blokkeren'}</summary>
            <ManagementForm action={manage} operation={access === 'Geblokkeerd' ? 'unblock' : 'block'}
              label={access === 'Geblokkeerd' ? 'Herstel aanmeldingen' : 'Bevestig blokkeren'}>
              <p>{access === 'Geblokkeerd' ? 'Deze gebruiker kan na herstel weer inloggen.' : 'Deze actie blokkeert nieuwe aanmeldingen voor dit account.'}</p>
            </ManagementForm>
          </details>
          <details className={styles.confirm}>
            <summary>Sessies beëindigen</summary>
            <ManagementForm action={revokePlatformSessions.bind(null, user.id)} label="Beëindig alle sessies" destructive>
              <label className={styles.check}><input name="confirmed" type="checkbox" required /> Ik bevestig het afmelden op alle apparaten.</label>
            </ManagementForm>
          </details>
        </>}
      </section>
    </div>
    <section className="panel">
      <h2>Gekoppelde vestigingen</h2>
      {locations.data.length ? <ul className={styles.locationLinks}>
        {locations.data.map(row => row.salons && <li key={row.salons.id}>
          <Link href={'/admin/platform/salons/' + row.salons.id}>{row.salons.name}</Link>
          {' · '}{row.role === 'owner' ? 'Eigenaar' : 'Beheerder'}
        </li>)}
      </ul> : <p className={styles.empty}>Dit account heeft nog geen gekoppelde vestigingen.</p>}
      {access === 'Actief' && <details className={styles.confirm}>
        <summary>Vestiging aanmaken voor dit account</summary>
        <ManagementForm action={createPlatformSalon.bind(null, accountId)} label="Vestiging aanmaken">
          <label>Salonnaam <input name="name" maxLength={100} required /></label>
          <label>Boekingslink <input name="slug" placeholder="naam-van-de-salon" maxLength={60} required /></label>
          <label>Adres <input name="address" maxLength={180} required /></label>
          <label>Landcode <input name="country" defaultValue="NL" minLength={2} maxLength={2} required /></label>
          <label>Telefoonnummer <input type="tel" name="phone" /></label>
        </ManagementForm>
      </details>}
    </section>
    <SupportNotes db={db} kind="account" id={user.id} />
  </div>
}
