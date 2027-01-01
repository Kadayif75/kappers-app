import { platformInvoices } from '@/lib/platformStripeInvoices'
import { platformStripeConfig } from '@/lib/stripeBilling'
import { billingStatus, platformDate } from './billing'
import { refundInvoice, resyncPlatformBilling } from './invoiceActions'
import ManagementForm from './ManagementForm'
import styles from './platform.module.css'

const invoiceStatus: Record<string, string> = { paid: 'Betaald', open: 'Openstaand', draft: 'Concept', void: 'Ongeldig gemaakt', uncollectible: 'Oninbaar' }

export default async function PlatformInvoices({ accountId, customer, subscription }: {
  accountId: string; customer?: string | null; subscription?: string | null
}) {
  const config = platformStripeConfig()
  let invoices: Awaited<ReturnType<typeof platformInvoices>> | null = null
  let issue = !config ? 'Live Stripe is nog niet ingericht voor deze omgeving.'
    : !customer ? 'Dit account heeft nog geen Stripe-klantreferentie.' : ''
  if (config && customer) {
    try { invoices = await platformInvoices(config, customer, subscription) }
    catch { issue = 'Stripe kon de facturen niet laden. Controleer Platformstatus.' }
  }
  return <section className="panel" id="facturen">
    <h2>Facturen en betalingen</h2>
    {config && subscription && <ManagementForm action={resyncPlatformBilling.bind(null, accountId)} label="Status opnieuw ophalen bij Stripe" />}
    {issue && <p className={styles.secondaryText}>{issue}</p>}
    {invoices?.length === 0 && <p className={styles.empty}>Er zijn nog geen facturen.</p>}
    {Boolean(invoices?.length) && <ul className={styles.issueList}>{invoices?.map(invoice => {
      const format = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: invoice.currency.toUpperCase() })
      const divisor = 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2)
      const amount = format.format(invoice.amount / divisor)
      return <li key={invoice.id}>
        <div><strong>{invoice.number || 'Factuur'}</strong>
          <small className={styles.secondaryText}>{platformDate(invoice.created)} · {amount} · {invoiceStatus[invoice.status ?? '']
            ?? billingStatus(invoice.status ? { status: invoice.status, linked: true } : null)}</small>
        </div>
        {invoice.link && <a className="button" href={invoice.link} target="_blank" rel="noopener noreferrer">Openen bij Stripe</a>}
        {invoice.canRefund && <details className={styles.confirm}>
          <summary>Volledig terugbetalen</summary>
          <p>Stripe maakt een creditnota en betaalt {format.format(invoice.paid / divisor)} terug.</p>
          <ManagementForm action={refundInvoice.bind(null, accountId, invoice.id, invoice.paid)} label="Terugbetaling uitvoeren" destructive>
            <label>Interne reden <input name="reason" maxLength={200} required /></label>
            <label>Typ TERUGBETALEN <input name="confirmation" autoComplete="off" maxLength={12} required /></label>
          </ManagementForm>
        </details>}
      </li>
    })}</ul>}
  </section>
}
