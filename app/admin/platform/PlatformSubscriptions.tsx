'use client'
import { Translated } from '@/components/LanguageProvider'

import Link from 'next/link'
import { useState } from 'react'
import type { SubscriptionPlan } from '@/lib/subscription'
import { billingCycle, billingPlan, billingStatus, platformDate, statusLabels, type PlatformBilling } from './billing'
import type { PlatformAccount } from './PlatformTables'
import styles from './platform.module.css'

export type SubscriptionAccount = {
  user: PlatformAccount
  billing?: PlatformBilling
  salons: string[]
  freeUntil?: string
}

const pageSize = 12

export default function PlatformSubscriptions({ rows, plans, initialStatus, grantDeadline }: {
  rows: SubscriptionAccount[]
  plans: Pick<SubscriptionPlan, 'id' | 'name'>[]
  initialStatus: string
  grantDeadline: string
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState(initialStatus)
  const [plan, setPlan] = useState('')
  const [cycle, setCycle] = useState('')
  const [page, setPage] = useState(1)
  const names = new Map(plans.map(plan => [plan.id, plan.name]))
  const needle = query.trim().toLowerCase()
  const visible = rows.filter(({ user, billing, salons, freeUntil }) => {
    if (needle && ![user.email, user.name, ...salons].some(value => value?.toLowerCase().includes(needle))) return false
    if (plan && (billing?.plan || (freeUntil ? 'flex' : null))?.toLowerCase() !== plan) return false
    if (cycle && billing?.cycle !== cycle) return false
    if (status === 'free') return Boolean(freeUntil)
    if (status === 'payment') return billing?.status === 'past_due' || billing?.status === 'unpaid'
    if (status === 'expiring') return Boolean(freeUntil && Date.parse(freeUntil) <= Date.parse(grantDeadline))
    if (status === 'none') return !freeUntil && !billing?.linked && !billing?.status && !billing?.plan
    if (status === 'canceling') return billing?.cancel_at_period_end === true && billing.status !== 'canceled'
    return !status || billing?.status === status
  })
  const last = Math.max(1, Math.ceil(visible.length / pageSize))
  const current = Math.min(page, last)
  const start = (current - 1) * pageSize

  function reset() {
    setQuery('')
    setStatus('')
    setPlan('')
    setCycle('')
    setPage(1)
  }

  return <section className={`panel ${styles.subscriptionSection}`} aria-labelledby="platform-subscriptions">
    <header className={styles.sectionHeading}>
      <h2 id="platform-subscriptions"><Translated value={"Abonnementen per account"} /></h2>
      <p>{rows.filter(row => row.billing?.linked).length} <Translated value={"gekoppelde Stripe-abonnementen"} /></p>
    </header>
    <div className={styles.filters}>
      <div>
        <label htmlFor="subscription-search"><Translated value={"Zoeken"} /></label>
        <input id="subscription-search" type="search" value={query} maxLength={100} placeholder="Naam, e-mailadres of salon"
          onChange={event => { setQuery(event.target.value); setPage(1) }} />
      </div>
      <div>
        <label htmlFor="subscription-status"><Translated value={"Status"} /></label>
        <select id="subscription-status" value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}>
          <option value=""><Translated value={"Alle statussen"} /></option>
          {Object.entries(statusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          <option value="free"><Translated value="Gratis toegang" /></option>
          <option value="payment">Betalingsproblemen</option>
          <option value="expiring">Gratis toegang verloopt</option>
          <option value="canceling"><Translated value={"Opzegging ingepland"} /></option>
          <option value="none"><Translated value={"Zonder abonnement"} /></option>
        </select>
      </div>
      <div>
        <label htmlFor="subscription-plan"><Translated value={"Pakket"} /></label>
        <select id="subscription-plan" value={plan} onChange={event => { setPlan(event.target.value); setPage(1) }}>
          <option value=""><Translated value={"Alle pakketten"} /></option>
          <option value="flex">BARBR</option>
          {plans.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="subscription-cycle"><Translated value={"Facturatie"} /></label>
        <select id="subscription-cycle" value={cycle} onChange={event => { setCycle(event.target.value); setPage(1) }}>
          <option value=""><Translated value={"Alle periodes"} /></option>
          <option value="month"><Translated value={"Maandelijks"} /></option>
          <option value="year"><Translated value={"Jaarlijks"} /></option>
        </select>
      </div>
      {(query || status || plan || cycle) && <button className="button" type="button" onClick={reset}><Translated value={"Wis filters"} /></button>}
    </div>
    {visible.length === 0 ? <p className={styles.empty} role="status"><Translated value={"Geen accounts gevonden voor deze filters."} /></p> : <>
      <div className="table-wrap">
        <table className={styles.table}>
          <thead><tr>
            <th scope="col"><Translated value={"Account"} /></th><th scope="col"><Translated value={"Salons"} /></th><th scope="col"><Translated value={"Pakket"} /></th>
            <th scope="col"><Translated value={"Facturatie"} /></th><th scope="col"><Translated value={"Status"} /></th><th scope="col"><Translated value={"Details"} /></th>
          </tr></thead>
          <tbody>{visible.slice(start, start + pageSize).map(({ user, billing, salons, freeUntil }) => <tr key={user.id}>
            <td><strong>{user.name || user.email || 'Account'}</strong>
              {user.name && user.email && <small className={styles.secondaryText}>{user.email}</small>}
            </td>
            <td>{salons.length ? salons[0] : '—'}{salons.length > 1 && <small className={styles.secondaryText}>+{salons.length - 1} {salons.length === 2 ? 'vestiging' : 'vestigingen'}</small>}</td>
            <td>{billingPlan(billing?.plan || (freeUntil ? 'flex' : null), names)}</td>
            <td>{billingCycle(billing?.cycle)}</td>
            <td>
              <span className={styles.badge} data-status={freeUntil ? 'active' : billing?.status ?? undefined}>
                {freeUntil ? <Translated value="Gratis toegang" /> : billingStatus(billing)}
              </span>
              {freeUntil && <small className={styles.secondaryText}><Translated value="Gratis tot" /> {platformDate(freeUntil)}</small>}
              {billing?.cancel_at_period_end && billing.status !== 'canceled' && <small className={styles.secondaryText}><Translated value={"Opzegging ingepland"} /></small>}
            </td>
            <td><Link href={'/admin/platform/abonnementen/' + user.id} prefetch={false}
              aria-label={`Bekijk abonnement van ${user.name || user.email || 'account'}`}><Translated value={"Bekijken"} /></Link></td>
          </tr>)}</tbody>
        </table>
      </div>
      <footer className={styles.pagination}>
        <p role="status">{start + 1}–{Math.min(start + pageSize, visible.length)} <Translated value={"van"} /> {visible.length} <Translated value={"accounts"} /></p>
        {last > 1 && <div>
          <button type="button" className="button" disabled={current === 1} onClick={() => setPage(current - 1)}><Translated value={"Vorige"} /></button>
          <button type="button" className="button" disabled={current === last} onClick={() => setPage(current + 1)}><Translated value={"Volgende"} /></button>
        </div>}
      </footer>
    </>}
  </section>
}
