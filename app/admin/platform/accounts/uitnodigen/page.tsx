import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { PageHeading } from '../../../StudioUi'
import { platformAdminDatabase } from '../../platformData'
import { invitePlatformAccount } from '../../accountActions'
import ManagementForm from '../../ManagementForm'
import styles from '../../platform.module.css'

export const metadata = { title: 'Account uitnodigen | BARBR' }

export default async function PlatformInvitePage() {
  await platformAdminDatabase()
  return <div className={styles.workspace}>
    <Link href="/admin/platform" className={styles.back}><Translated value={"← Terug naar platformbeheer"} /></Link>
    <PageHeading title="Account uitnodigen" description="Stuur een persoonlijke link waarmee de gebruiker zelf een wachtwoord kan kiezen." />
    <section className="panel">
      <ManagementForm action={invitePlatformAccount} label="Verstuur uitnodiging">
        <label><Translated value={"E-mailadres"} /> <input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      </ManagementForm>
    </section>
  </div>
}
