'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { SubscriptionPlan } from '@/lib/subscription'
import { billingCycle, billingPlan, billingStatus, statusLabels, type PlatformBilling } from './billing'
import type { PlatformAccount } from './PlatformTables'
import styles from './platform.module.css'

export type SubscriptionAccount = {
  user: PlatformAccount
  billing?: PlatformBilling
  salons: string[]
}

const pageSize = 12

export default function PlatformSubscriptions({ rows, plans }: {
  rows: SubscriptionAccount[]
  plans: Pick<SubscriptionPlan, 'id' | 'name'>[]
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [plan, setPlan] = useState('')
  const [cycle, setCycle] = useState('')
  const [page, setPage] = useState(1)
  const names = new Map(plans.map(plan => [plan.id, plan.name]))
  const needle = query.trim().toLowerCase()
  const visible = rows.filter(({ user, billing, salons }) => {
    if (needle && ![user.email, user.name, ...salons].some(value => value?.toLowerCase().includes(needle))) return false
    if (plan && billing?.plan?.toLowerCase() !== plan) return false
    if (cycle && billing?.cycle !== cycle) return false
    if (status === 'none') return !billing?.linked && !billing?.status && !billing?.plan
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
      <h2 id="platform-subscriptions">Abonnementen per account</h2>
      <p>{rows.filter(row => row.billing?.linked).length} gekoppelde Stripe-abonnementen</p>
    </header>
    <div className={styles.filters}>
      <div>
        <label htmlFor="subscription-search">Zoeken</label>
        <input id="subscription-search" type="search" value={query} maxLength={100} placeholder="Naam, e-mailadres of salon"
          onChange={event => { setQuery(event.target.value); setPage(1) }} />
      </div>
      <div>
        <label htmlFor="subscription-status">Status</label>
        <select id="subscription-status" value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}>
          <option value="">Alle statussen</option>
          {Object.entries(statusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          <option value="canceling">Opzegging ingepland</option>
          <option value="none">Zonder abonnement</option>
        </select>
      </div>
      <div>
        <label htmlFor="subscription-plan">Pakket</label>
        <select id="subscription-plan" value={plan} onChange={event => { setPlan(event.target.value); setPage(1) }}>
          <option value="">Alle pakketten</option>
          <option value="flex">BARBR</option>
          {plans.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="subscription-cycle">Facturatie</label>
        <select id="subscription-cycle" value={cycle} onChange={event => { setCycle(event.target.value); setPage(1) }}>
          <option value="">Alle periodes</option>
          <option value="month">Maandelijks</option>
          <option value="year">Jaarlijks</option>
        </select>
      </div>
      {(query || status || plan || cycle) && <button className="button" type="button" onClick={reset}>Wis filters</button>}
    </div>
    {visible.length === 0 ? <p className={styles.empty} role="status">Geen accounts gevonden voor deze filters.</p> : <>
      <div className="table-wrap">
        <table className={styles.table}>
          <thead><tr>
            <th scope="col">Account</th><th scope="col">Salons</th><th scope="col">Pakket</th>
            <th scope="col">Facturatie</th><th scope="col">Status</th><th scope="col">Details</th>
          </tr></thead>
          <tbody>{visible.slice(start, start + pageSize).map(({ user, billing, salons }) => <tr key={user.id}>
            <td><strong>{user.name || user.email || 'Account'}</strong>
              {user.name && user.email && <small className={styles.secondaryText}>{user.email}</small>}
            </td>
            <td>{salons.length ? salons[0] : '—'}{salons.length > 1 && <small className={styles.secondaryText}>+{salons.length - 1} {salons.length === 2 ? 'vestiging' : 'vestigingen'}</small>}</td>
            <td>{billingPlan(billing?.plan, names)}</td>
            <td>{billingCycle(billing?.cycle)}</td>
            <td>
              <span className={styles.badge} data-status={billing?.status ?? undefined}>{billingStatus(billing)}</span>
              {billing?.cancel_at_period_end && billing.status !== 'canceled' && <small className={styles.secondaryText}>Opzegging ingepland</small>}
            </td>
            <td><Link href={'/admin/platform/abonnementen/' + user.id} prefetch={false}
              aria-label={`Bekijk abonnement van ${user.name || user.email || 'account'}`}>Bekijken</Link></td>
          </tr>)}</tbody>
        </table>
      </div>
      <footer className={styles.pagination}>
        <p role="status">{start + 1}–{Math.min(start + pageSize, visible.length)} van {visible.length} accounts</p>
        {last > 1 && <div>
          <button type="button" className="button" disabled={current === 1} onClick={() => setPage(current - 1)}>Vorige</button>
          <button type="button" className="button" disabled={current === last} onClick={() => setPage(current + 1)}>Volgende</button>
        </div>}
      </footer>
    </>}
  </section>
}
