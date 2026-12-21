'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Check, CreditCard, ReceiptText } from 'lucide-react'
import { hasActiveSubscription } from '@/lib/subscription'
import styles from './barbr.module.css'

const coreFeatures = [
  'Online boekingspagina voor je salon',
  'Agenda voor online en handmatige afspraken',
  'Team en behandelingen beheren',
  'Klantenoverzicht en afspraakgeschiedenis',
  'Kasboek en inzichten in omzet en boekingen',
]
const businessFeature = 'Meerdere vestigingen beheren'

const statusLabels = {
  active: 'Actief',
  trialing: 'Proefperiode',
  past_due: 'Betaling achterstallig',
  unpaid: 'Onbetaald',
  canceled: 'Opgezegd',
  incomplete: 'Betaling in behandeling',
  incomplete_expired: 'Aanvraag verlopen',
  paused: 'Gepauzeerd',
} as const

type Billing = { plan: string | null; status: string | null; cycle: string | null } | null
type PortalAction = 'pakket' | 'facturen'

export default function AccountBilling({ billing, portalEnabled, onPlans }: { billing: Billing; portalEnabled: boolean; onPlans?: () => void }) {
  const [pending, setPending] = useState<PortalAction | null>(null)
  const [error, setError] = useState('')
  const business = billing?.plan?.toLowerCase() === 'business'
  const status = billing?.status
  const active = hasActiveSubscription(status)
  const label = status && Object.hasOwn(statusLabels, status)
    ? statusLabels[status as keyof typeof statusLabels]
    : 'Geen actieve status'
  const cycle = billing?.cycle === 'year' ? 'Jaarlijks' : billing?.cycle === 'month' ? 'Maandelijks' : null
  const features = business ? [...coreFeatures, businessFeature] : coreFeatures
  const canChangePlan = portalEnabled && active
  const planChangeUnavailable = active && !portalEnabled ? 'Het Stripe-portaal is nog niet gekoppeld.' : null

  async function openPortal(action: PortalAction) {
    setError('')
    setPending(action)
    try {
      const response = await fetch('/api/account/billing-portal' + (action === 'pakket' ? '?actie=pakket' : ''), { method: 'POST' })
      const data = await response.json()
      if (!response.ok || !data.url) {
        setError(data.error || 'Het betaalportaal kon niet worden geopend.')
        return
      }
      window.location.assign(data.url)
    } catch {
      setError('Het betaalportaal kon niet worden geopend.')
    } finally {
      setPending(null)
    }
  }

  return <>
    <div className={styles.accountPlan}>
      <div className={styles.accountPlanIdentity}>
        <CreditCard size={22} aria-hidden="true" />
        <div>
          <h4>{business ? 'Business' : billing?.plan || 'Geen abonnement gekoppeld'}</h4>
          {billing && <p>{cycle ? `${label} · ${cycle}` : label}</p>}
        </div>
      </div>
      <div className={styles.accountPlanAction}>
        {active ? <button type="button" className={styles.accountBillingAction} disabled={!canChangePlan || pending !== null}
          aria-busy={pending === 'pakket'} onClick={() => void openPortal('pakket')}>
          {pending === 'pakket' ? 'Stripe openen…' : 'Pakket wijzigen'}
          <ArrowUpRight size={15} aria-hidden="true" />
        </button> : <Link className={styles.accountBillingAction} href="/admin/abonnement" onClick={onPlans}>
          Abonnement kiezen <ArrowUpRight size={15} aria-hidden="true" />
        </Link>}
        {planChangeUnavailable && <p>{planChangeUnavailable}</p>}
      </div>
    </div>
    {billing?.plan && <section className={styles.accountPlanFeatures}>
      <h4>Inbegrepen bij {business ? 'Business' : billing.plan}</h4>
      <ul>{features.map(feature => <li key={feature}><Check size={16} aria-hidden="true" />{feature}</li>)}</ul>
    </section>}
    <section className={styles.accountInvoiceSection}>
      <div className={styles.accountSettingRow}>
        <h4><ReceiptText size={17} aria-hidden="true" /> Facturen</h4>
        {portalEnabled && <button type="button" className={styles.accountLink} disabled={pending !== null}
          onClick={() => void openPortal('facturen')}>
          {pending === 'facturen' ? 'Stripe openen…' : 'Bekijk in Stripe'} <ArrowUpRight size={15} aria-hidden="true" />
        </button>}
      </div>
      <p>{portalEnabled ? 'Bekijk je testfacturen en betaalgegevens in het Stripe-portaal.' : 'Facturen worden beschikbaar zodra je facturatie aan Stripe is gekoppeld.'}</p>
    </section>
    {error && <p className={styles.accountFormMessage} role="alert">{error}</p>}
  </>
}
