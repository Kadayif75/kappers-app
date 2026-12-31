import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { PageHeading } from '../../StudioUi'
import { platformAdminDatabase } from '../platformData'
import styles from '../platform.module.css'

export const metadata = { title: 'Platformlogboek | BARBR' }

const actions: Record<string, string> = {
  account_invited: 'Uitnodiging voor account', account_recovery: 'Wachtwoordherstel',
  account_blocked: 'Account geblokkeerd', account_unblocked: 'Account hersteld',
  salon_updated: 'Salongegevens gewijzigd', booking_paused: 'Boeken gepauzeerd', booking_resumed: 'Boeken hervat',
  salon_deleted: 'Salon verwijderd',
  free_access_set: 'Gratis toegang toegekend of aangepast', free_access_removed: 'Gratis toegang ingetrokken',
  stripe_checkout_created: 'Stripe-betaallink aangemaakt', stripe_plan_changed: 'Stripe-pakket gewijzigd',
  stripe_canceled_now: 'Stripe-abonnement direct beëindigd',
  stripe_subscription_linked: 'Stripe-abonnement gekoppeld', stripe_subscription_unlinked: 'Stripe-koppeling verwijderd',
  stripe_cancel_scheduled: 'Stripe-opzegging ingepland', stripe_cancel_removed: 'Stripe-opzegging ingetrokken',
  stripe_dispute: 'Stripe-betalingsgeschil', stripe_refund: 'Stripe-terugbetaling', stripe_fraud_warning: 'Stripe-fraudewaarschuwing',
}
const outcomes: Record<string, string> = {
  started: 'Gestart', succeeded: 'Afgerond', failed: 'Mislukt', unconfirmed: 'Resultaat onbevestigd',
}
const time = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Amsterdam' })

export default async function PlatformActivityPage() {
  const db = await platformAdminDatabase()
  const { data } = await db.from('barbr_platform_activity')
    .select('id,actor_id,target_kind,target_id,action,outcome,created_at,details')
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50)
    .returns<{ id: string; actor_id: string | null; target_kind: string; target_id: string | null; action: string; outcome: string;
      created_at: string; details: { reason?: string; expires_at?: string } | null }[]>()
    .throwOnError()
  const actorIds = [...new Set(data.flatMap(row => row.actor_id ? [row.actor_id] : []))]
  const actors = new Map(await Promise.all(actorIds.map(async id => {
    const { data } = await db.auth.admin.getUserById(id)
    return [id, data?.user?.email] as const
  })))

  return <div className={styles.workspace}>
    <Link href="/admin/platform" className={styles.back}><Translated value={"← Terug naar platformbeheer"} /></Link>
    <PageHeading title="Platformlogboek" description="De laatste 50 beheeracties en Stripe-meldingen." />
    <section className="panel">
      {data.length === 0 ? <p><Translated value={"Er zijn nog geen acties vastgelegd."} /></p> : <div className="table-wrap">
        <table className={styles.table}>
          <thead><tr><th scope="col"><Translated value={"Tijdstip"} /></th><th scope="col"><Translated value={"Uitgevoerd door"} /></th><th scope="col"><Translated value={"Actie"} /></th><th scope="col"><Translated value={"Doel"} /></th><th scope="col"><Translated value={"Resultaat"} /></th></tr></thead>
          <tbody>{data.map(row => <tr key={row.id}>
            <td>{time.format(new Date(row.created_at))}</td>
            <td>{row.actor_id ? actors.get(row.actor_id) || row.actor_id.slice(0, 8) : 'Stripe'}</td>
            <td>{actions[row.action] || row.action}
              {row.details?.reason && <small className={styles.secondaryText}>{row.details.reason}</small>}</td>
            <td>{row.target_id && row.action === 'salon_deleted' ? `Salon ${row.target_id.slice(0, 8)}`
              : row.target_id ? <Link prefetch={false} href={'/admin/platform/' + (row.target_kind === 'salon' ? 'salons/' : 'accounts/') + row.target_id}>
              {row.target_kind === 'salon' ? 'Salon' : 'Account'} {row.target_id.slice(0, 8)}
            </Link> : '—'}</td>
            <td>{outcomes[row.outcome] || row.outcome}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  </div>
}
