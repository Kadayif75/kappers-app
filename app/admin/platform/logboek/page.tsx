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
  salon_archived: 'Vestiging gearchiveerd', salon_restored: 'Vestiging hersteld', salon_opening_hours: 'Openingstijden aangepast',
  salon_booking_setting: 'Online boeken aangepast', salon_owner_transferred: 'Eigenaar gewijzigd',
  salon_employee_visibility: 'Teamlid online aangepast', salon_service_visibility: 'Behandeling online aangepast',
  salon_employee_saved: 'Medewerker opgeslagen', salon_service_saved: 'Behandeling opgeslagen',
  salon_widget_origins: 'Widgettoegang aangepast', support_note_added: 'Supportnotitie toegevoegd',
  support_booking_canceled: 'Afspraak geannuleerd via support', support_booking_moved: 'Afspraak verplaatst via support',
  account_sessions_revoked: 'Accountsessies beëindigd', salon_exported: 'Salongegevens geëxporteerd', salon_created: 'Vestiging aangemaakt',
  stripe_credit_refund: 'Stripe-creditnota en terugbetaling', stripe_subscription_resynced: 'Stripe-status opnieuw opgehaald',
  reminders_run: 'Herinneringen handmatig verwerkt',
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

export default async function PlatformActivityPage({ searchParams }: {
  searchParams: Promise<{ action?: string; outcome?: string; page?: string }>
}) {
  const db = await platformAdminDatabase()
  const filters = await searchParams
  const action = filters.action && Object.hasOwn(actions, filters.action) ? filters.action : ''
  const outcome = filters.outcome && Object.hasOwn(outcomes, filters.outcome) ? filters.outcome : ''
  const page = filters.page && /^[1-9]\d{0,3}$/.test(filters.page) ? Number(filters.page) : 1
  const offset = (page - 1) * 50
  let rows = db.from('barbr_platform_activity').select('id,actor_id,target_kind,target_id,action,outcome,created_at,details')
  if (action) rows = rows.eq('action', action)
  if (outcome) rows = rows.eq('outcome', outcome)
  const { data } = await rows.order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + 50)
    .returns<{ id: string; actor_id: string | null; target_kind: string; target_id: string | null; action: string; outcome: string;
      created_at: string; details: { reason?: string; expires_at?: string } | null }[]>()
    .throwOnError()
  const log = data.slice(0, 50)
  const actorIds = [...new Set(log.flatMap(row => row.actor_id ? [row.actor_id] : []))]
  const actorRows = actorIds.length ? await db.rpc('barbr_platform_actor_emails', { p_ids: actorIds })
    : null
  const emails: { id: string; email: string | null }[] = Array.isArray(actorRows?.data) ? actorRows.data : []
  const actors = new Map(emails.map(row => [row.id, row.email]))
  const pagePath = (number: number) => '/admin/platform/logboek?' + new URLSearchParams({ action, outcome, page: String(number) })

  return <div className={styles.workspace}>
    <Link href="/admin/platform" className={styles.back}><Translated value={"← Terug naar platformbeheer"} /></Link>
    <PageHeading title="Platformlogboek" description="Beheeracties, resultaten en Stripe-meldingen." />
    <section className="panel">
      <form className={styles.filters} method="get" action="/admin/platform/logboek">
        <div><label htmlFor="log-action">Actie</label><select id="log-action" name="action" defaultValue={action}>
          <option value="">Alle acties</option>
          {Object.entries(actions).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select></div>
        <div><label htmlFor="log-outcome">Resultaat</label><select id="log-outcome" name="outcome" defaultValue={outcome}>
          <option value="">Alle resultaten</option>
          {Object.entries(outcomes).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select></div>
        <button className="button" type="submit">Filteren</button>
      </form>
      {log.length === 0 ? <p>Geen acties gevonden.</p> : <div className="table-wrap">
        <table className={styles.table}>
          <thead><tr><th scope="col"><Translated value={"Tijdstip"} /></th><th scope="col"><Translated value={"Uitgevoerd door"} /></th><th scope="col"><Translated value={"Actie"} /></th><th scope="col"><Translated value={"Doel"} /></th><th scope="col"><Translated value={"Resultaat"} /></th></tr></thead>
          <tbody>{log.map(row => <tr key={row.id}>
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
      <div className={styles.pagination}>
        {page > 1 && <Link className="button" href={pagePath(page - 1)}>Vorige</Link>}
        {data.length > 50 && <Link className="button" href={pagePath(page + 1)}>Volgende</Link>}
      </div>
    </section>
  </div>
}
