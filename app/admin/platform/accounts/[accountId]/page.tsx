import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeading } from '../../../StudioUi'
import { managePlatformAccount } from '../../accountActions'
import { accountAccess, isPlatformId, platformAccount, platformAdminContext } from '../../platformData'
import ManagementForm from '../../ManagementForm'
import { platformDate } from '../../billing'
import styles from '../../platform.module.css'

export const metadata = { title: 'Accountbeheer | BARBR' }

export default async function PlatformAccountPage({ params }: { params: Promise<{ accountId: string }> }) {
  const { db, actorId } = await platformAdminContext()
  const { accountId } = await params
  if (!isPlatformId(accountId)) notFound()
  const { data, error } = await db.auth.admin.getUserById(accountId)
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
        </>}
      </section>
    </div>
  </div>
}
