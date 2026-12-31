'use client'
import { apiFetch } from '@/services/http'
import { Translated } from '@/components/LanguageProvider'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Check, CreditCard, ReceiptText } from 'lucide-react'
import { activeAccessGrant, flexCapacity, flexPlan, flexQuote, hasActiveSubscription, includedPlanFeatures, readPlanPreference, type AccessGrant } from '@/lib/subscription'
import styles from './barbr.module.css'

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

export type BillingOverview = {
  plan: string | null; status: string | null; cycle: string | null; extra_barbers: number; extra_locations: number
  base_tax_inclusive?: boolean; accessGrant?: AccessGrant | null
} | null

export default function AccountBilling({ billing, portalEnabled, onPlans }: { billing: BillingOverview; portalEnabled: boolean; onPlans?: () => void }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const plan = readPlanPreference(billing?.plan?.toLowerCase())
  const flexible = billing?.plan === flexPlan
  const capacity = flexible ? flexCapacity({ barbers: billing.extra_barbers, locations: billing.extra_locations }) : null
  const quote = capacity ? flexQuote(capacity, Boolean(billing?.base_tax_inclusive)) : null
  const planName = flexible ? 'BARBR' : plan ? plan[0].toUpperCase() + plan.slice(1) : billing?.plan
  const status = billing?.status
  const active = hasActiveSubscription(status)
  const access = active ? null : activeAccessGrant(billing)
  const label = status && Object.hasOwn(statusLabels, status)
    ? statusLabels[status as keyof typeof statusLabels]
    : 'Geen actieve status'
  const cycle = billing?.cycle === 'year' ? 'Jaarlijks' : billing?.cycle === 'month' ? 'Maandelijks' : null
  const trialing = status === 'trialing'
  const features = access || flexible ? includedPlanFeatures(flexPlan) : plan ? includedPlanFeatures(plan) : []

  async function openPortal() {
    setError('')
    setPending(true)
    try {
      const response = await apiFetch('/api/account/billing-portal', { method: 'POST' })
      const data = await response.json()
      if (!response.ok || !data.url) {
        setError(data.error || 'Het betaalportaal kon niet worden geopend.')
        return
      }
      window.location.assign(data.url)
    } catch {
      setError('Het betaalportaal kon niet worden geopend.')
    } finally {
      setPending(false)
    }
  }

  return <>
    <div className={styles.accountPlan}>
      <div className={styles.accountPlanIdentity}>
        <CreditCard size={22} aria-hidden="true" />
        <div>
          <h4>{access ? 'Tijdelijke gratis toegang' : planName || 'Geen abonnement gekoppeld'}</h4>
          {access ? <>
            <p><Translated value="Gratis tot" /> {trialDate.format(new Date(access.expires_at))}</p>
            <p>{access.barbers} <Translated value="medewerkers" /> · {access.locations} <Translated value="vestigingen" /></p>
          </> : billing && <p>{cycle ? `${label} · ${cycle}` : label}</p>}
          {!access && capacity && quote && <>
            <p><strong>{euro.format(quote.total / 100)}</strong> <Translated value={trialing
              ? 'per maand na je proefperiode incl. Nederlandse btw (indicatie)'
              : 'per maand incl. Nederlandse btw (indicatie)'} /></p>
            <p>{capacity.barbers} <Translated value="medewerkers" /> · {capacity.locations} <Translated value="vestigingen" /></p>
          </>}
        </div>
      </div>
      <div className={styles.accountPlanAction}>
        {(!active || (flexible && onPlans)) && <Link className={styles.accountBillingAction} href="/admin/abonnement" onClick={onPlans}>
          {active ? 'Extra’s aanpassen' : 'Abonnement bekijken'} <ArrowUpRight size={15} aria-hidden="true" />
        </Link>}
      </div>
    </div>
    {features.length > 0 && <section className={styles.accountPlanFeatures}>
      <h4><Translated value={"Inbegrepen bij"} /> {access ? 'BARBR' : planName}</h4>
      <ul>{features.map(feature => <li key={feature}><Check size={16} aria-hidden="true" />{feature}</li>)}</ul>
    </section>}
    <section className={styles.accountInvoiceSection}>
      <div className={styles.accountSettingRow}>
        <h4><ReceiptText size={17} aria-hidden="true" /> <Translated value={"Facturen"} /></h4>
        {portalEnabled && billing?.status && <button type="button" className={styles.accountLink} disabled={pending}
          onClick={() => void openPortal()}>
          {pending ? 'Stripe openen…' : 'Bekijk in Stripe'} <ArrowUpRight size={15} aria-hidden="true" />
        </button>}
      </div>
      <p>{portalEnabled && billing?.status
        ? 'Bekijk facturen, wijzig je betaalmethode of beheer je opzegging in Stripe.'
        : 'Facturen worden beschikbaar zodra je facturatie aan Stripe is gekoppeld.'}</p>
    </section>
    {error && <p className={styles.accountFormMessage} role="alert">{error}</p>}
  </>
}

const euro = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
const trialDate = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeZone: 'Europe/Amsterdam' })
