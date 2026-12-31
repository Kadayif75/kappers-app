'use client'
import { Translated } from '@/components/LanguageProvider'

import Link from 'next/link'
import { useState } from 'react'
import type { SubscriptionPlan } from '@/lib/subscription'
import BookingPause from './BookingPause'
import PlatformSubscriptions from './PlatformSubscriptions'
import { platformDate, type PlatformBilling } from './billing'
import styles from './platform.module.css'

export type Salon = { id: string; name: string; slug: string; owner_id: string | null;
  salon_managers: { user_id: string }[];
  kapper_salon_settings: { platform_booking_paused: boolean } | null }

export type PlatformAccount = { id: string; name: string; email?: string; created_at: string; role: string }

const tabs = ['Abonnementen', 'Salons', 'Accounts'] as const

export default function PlatformTables({ users, salons, billing, plans, grants, initialTab }: {
  users: PlatformAccount[]; salons: Salon[]; billing: PlatformBilling[]; plans: Pick<SubscriptionPlan, 'id' | 'name'>[]
  grants: { owner_id: string; expires_at: string }[]
  initialTab: (typeof tabs)[number]
}) {
  const [tab, setTab] = useState(initialTab)
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const usersById = new Map(users.map(user => [user.id, user]))
  const billingByOwner = new Map(billing.map(entry => [entry.owner_id, entry]))
  const grantByOwner = new Map(grants.map(entry => [entry.owner_id, entry.expires_at]))
  const visibleSalons = salons.filter(salon => !search ||
    [salon.name, salon.slug, usersById.get(salon.owner_id ?? '')?.email].some(value => value?.toLowerCase().includes(search)))
  const owners = new Set(visibleSalons.map(salon => salon.owner_id))
  const visibleUsers = users.filter(user => !search || owners.has(user.id) || user.name.toLowerCase().includes(search) || user.email?.toLowerCase().includes(search))
  const salonsByOwner = new Map<string, string[]>()
  for (const salon of salons) {
    for (const manager of salon.salon_managers) {
      const names = salonsByOwner.get(manager.user_id)
      if (names) names.push(salon.name)
      else salonsByOwner.set(manager.user_id, [salon.name])
    }
  }
  const subscriptions = users.map(user => ({ user, billing: billingByOwner.get(user.id),
    salons: salonsByOwner.get(user.id) ?? [], freeUntil: grantByOwner.get(user.id) }))
    .sort((a, b) => Number(Boolean(b.billing?.linked || b.freeUntil)) - Number(Boolean(a.billing?.linked || a.freeUntil)) ||
      b.user.created_at.localeCompare(a.user.created_at))

  return <>
    <div className={styles.tabs} role="group" aria-label="Onderdelen van Platformbeheer">
      {tabs.map(item => <button type="button" key={item} aria-pressed={tab === item}
        onClick={() => { setTab(item); setQuery('') }}>{item}</button>)}
    </div>
    <div hidden={tab !== 'Abonnementen'}>
      <PlatformSubscriptions rows={subscriptions} plans={plans} />
    </div>
    {tab !== 'Abonnementen' && <div className={styles.search}>
      <label htmlFor="platform-search">{tab === 'Salons' ? 'Zoek op salonnaam of e-mailadres' : 'Zoek op naam, e-mailadres of salon'}</label>
      <div>
        <input id="platform-search" type="search" value={query} maxLength={100}
          onChange={event => setQuery(event.target.value)} />
        {query && <button type="button" className="button" onClick={() => setQuery('')}><Translated value={"Wissen"} /></button>}
      </div>
    </div>}
    {tab === 'Salons' && <section className="panel">
      <h2><Translated value={"Salons"} /></h2>
      {visibleSalons.length === 0 ? <p><Translated value={"Geen salons gevonden."} /></p> : <div className="table-wrap">
        <table className={styles.table}>
          <thead><tr><th scope="col"><Translated value={"Salon"} /></th><th scope="col"><Translated value={"Eigenaar"} /></th><th scope="col"><Translated value={"Platformpauze"} /></th><th scope="col"><Translated value={"Actie"} /></th></tr></thead>
          <tbody>{visibleSalons.map(salon => {
            const paused = salon.kapper_salon_settings?.platform_booking_paused === true
            return <tr key={salon.id}>
              <td><Link prefetch={false} href={'/admin/platform/salons/' + salon.id}>{salon.name}</Link></td>
              <td>{salon.owner_id ? <Link prefetch={false} href={'/admin/platform/accounts/' + salon.owner_id}>
                {usersById.get(salon.owner_id)?.email || 'Account bekijken'}
              </Link> : '—'}</td>
              <td>{paused ? 'Gepauzeerd' : 'Geen pauze'}</td>
              <td><BookingPause salonId={salon.id} paused={paused} /></td>
            </tr>
          })}</tbody>
        </table>
      </div>}
    </section>}
    {tab === 'Accounts' && <section className="panel">
      <h2><Translated value={"Accounts"} /></h2>
      {visibleUsers.length === 0 ? <p><Translated value={"Geen accounts gevonden."} /></p> : <div className="table-wrap">
        <table className={styles.table}>
          <thead><tr><th scope="col"><Translated value={"Naam"} /></th><th scope="col"><Translated value={"E-mailadres"} /></th><th scope="col"><Translated value={"Rol"} /></th><th scope="col"><Translated value={"Aangemaakt"} /></th><th scope="col"><Translated value={"Actie"} /></th></tr></thead>
          <tbody>{visibleUsers.map(user => <tr key={user.id}>
            <td>{user.name || '—'}</td><td>{user.email || '—'}</td><td>{user.role}</td><td>{platformDate(user.created_at)}</td>
            <td><Link prefetch={false} href={'/admin/platform/accounts/' + user.id}><Translated value={"Beheren"} /></Link></td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>}
  </>
}
