import Link from 'next/link'
import { mailConfig } from '@/lib/mail'
import { platformStripeConfig } from '@/lib/stripeBilling'
import { PageHeading } from '../../StudioUi'
import { platformAdminDatabase } from '../platformData'
import { platformDateTime } from '../billing'
import ManagementForm from '../ManagementForm'
import { processPlatformReminders } from './actions'
import styles from '../platform.module.css'

export const metadata = { title: 'Platformstatus | BARBR' }
export const maxDuration = 60

type Health = {
  operation: string; last_run_at: string; last_success_at: string | null; last_error_at: string | null
  success_count: number; failure_count: number
}

export default async function PlatformSystemPage() {
  const db = await platformAdminDatabase()
  const [health, due] = await Promise.all([
    db.from('barbr_platform_health').select('operation,last_run_at,last_success_at,last_error_at,success_count,failure_count')
      .returns<Health[]>().throwOnError(),
    db.from('due_appointment_reminders').select('booking_id', { head: true, count: 'exact' }),
  ])
  const byOperation = new Map(health.data.map(row => [row.operation, row]))
  const stripe = platformStripeConfig()
  const mail = mailConfig()
  const cron = (process.env.APPOINTMENT_REMINDER_CRON_SECRET?.trim().length ?? 0) >= 32
  const services = [
    { key: 'mail', name: 'E-mailverzending', configured: Boolean(mail), mode: mail?.mode === 'mailpit' ? 'Lokale testinbox' : 'Resend' },
    { key: 'stripe', name: 'Stripe-webhooks', configured: Boolean(stripe), mode: stripe?.livemode ? 'Productiebetalingen' : 'Testbetalingen' },
    { key: 'reminders', name: 'Afspraakherinneringen', configured: Boolean(mail && cron), mode: 'Geplande taak' },
  ]
  return <div className={styles.workspace}>
    <Link href="/admin/platform" className={styles.back}>← Terug naar platformbeheer</Link>
    <PageHeading title="Platformstatus" description="Koppelingen, recente verwerking en geplande taken." />
    <div className={styles.detailGrid}>{services.map(service => {
      const state = byOperation.get(service.key)
      const latestFailed = Boolean(state && state.last_run_at === state.last_error_at)
      return <section className="panel" key={service.key}>
        <h2>{service.name}</h2>
        <span className={styles.badge} data-status={!service.configured || latestFailed ? 'past_due' : state ? 'active' : undefined}>
          {!service.configured ? 'Configuratie ontbreekt' : !state ? 'Ingesteld · nog niet verwerkt' : latestFailed ? 'Laatste verwerking mislukt' : service.mode}
        </span>
        <dl className={styles.fields}>
          <div><dt>Laatste verwerking</dt><dd>{platformDateTime(state?.last_run_at)}</dd></div>
          <div><dt>Laatst gelukt</dt><dd>{platformDateTime(state?.last_success_at)}</dd></div>
          <div><dt>Laatst mislukt</dt><dd>{platformDateTime(state?.last_error_at)}</dd></div>
          <div><dt>Geslaagd / mislukt</dt><dd>{state?.success_count ?? 0} / {state?.failure_count ?? 0}</dd></div>
        </dl>
      </section>
    })}</div>
    <section className="panel">
      <h2>Herinneringen verwerken</h2>
      <p className={styles.secondaryText}>{due.error ? 'Het aantal nu geplande herinneringen is niet beschikbaar.' : `${due.count ?? 0} afspraken in het huidige verzendvenster.`}</p>
      {mail && <ManagementForm action={processPlatformReminders} label="Verwerk openstaande herinneringen">
        <label className={styles.check}><input name="confirmed" type="checkbox" required /> Ik bevestig het versturen volgens de ingestelde salonvoorkeuren.</label>
      </ManagementForm>}
    </section>
  </div>
}
