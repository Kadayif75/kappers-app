'use client'

import Link from 'next/link'
import { useState } from 'react'
import BookingPause from './BookingPause'
import styles from './platform.module.css'

export type Salon = { id: string; name: string; slug: string; owner_id: string | null;
  kapper_salon_settings: { platform_booking_paused: boolean } | null }
export type Billing = { owner_id: string; plan: string | null; cycle: string | null; status: string | null }

export type PlatformAccount = { id: string; email?: string; created_at: string; role: string }

const subscriptionStatus: Record<string, string> = {
  active: 'Actief', trialing: 'Proefperiode', past_due: 'Betaling achterstallig', unpaid: 'Onbetaald',
  canceled: 'Opgezegd', incomplete: 'Betaling in behandeling', incomplete_expired: 'Aanvraag verlopen', paused: 'Gepauzeerd',
}

const localDate = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeZone: 'Europe/Amsterdam' })
export default function PlatformTables({ users, salons, billing }: {
  users: PlatformAccount[]; salons: Salon[]; billing: Billing[]
}) {
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const usersById = new Map(users.map(user => [user.id, user]))
  const billingByOwner = new Map(billing.map(entry => [entry.owner_id, entry]))
  const visibleSalons = salons.filter(salon => !search ||
    [salon.name, salon.slug, usersById.get(salon.owner_id ?? '')?.email].some(value => value?.toLowerCase().includes(search)))
  const owners = new Set(visibleSalons.map(salon => salon.owner_id))
  const visibleUsers = users.filter(user => !search || owners.has(user.id) || user.email?.toLowerCase().includes(search))

  return <>
    <div className={styles.search}>
      <label htmlFor="platform-search">Zoek op salonnaam of e-mailadres</label>
      <div>
        <input id="platform-search" type="search" value={query} maxLength={100}
          onChange={event => setQuery(event.target.value)} />
        {query && <button type="button" className="button" onClick={() => setQuery('')}>Wissen</button>}
      </div>
    </div>
    <section className="panel">
      <h2>Salons</h2>
      {visibleSalons.length === 0 ? <p>Geen salons gevonden.</p> : <div className="table-wrap">
        <table className={styles.table}>
          <thead><tr><th scope="col">Salon</th><th scope="col">Eigenaar</th><th scope="col">Platformpauze</th><th scope="col">Actie</th></tr></thead>
          <tbody>{visibleSalons.map(salon => {
            const paused = salon.kapper_salon_settings?.platform_booking_paused === true
            return <tr key={salon.id}>
              <td><Link href={'/' + encodeURIComponent(salon.slug)}>{salon.name}</Link></td>
              <td>{usersById.get(salon.owner_id ?? '')?.email || '—'}</td>
              <td>{paused ? 'Gepauzeerd' : 'Geen pauze'}</td>
              <td><BookingPause salonId={salon.id} paused={paused} /></td>
            </tr>
          })}</tbody>
        </table>
      </div>}
    </section>
    <section className="panel">
      <h2>Accounts en abonnementen</h2>
      {visibleUsers.length === 0 ? <p>Geen accounts gevonden.</p> : <div className="table-wrap">
        <table className={styles.table}>
          <thead><tr><th scope="col">E-mailadres</th><th scope="col">Rol</th><th scope="col">Aangemaakt</th><th scope="col">Pakket</th><th scope="col">Status</th></tr></thead>
          <tbody>{visibleUsers.map(user => {
            const entry = billingByOwner.get(user.id)
            return <tr key={user.id}>
              <td>{user.email || '—'}</td><td>{user.role}</td><td>{localDate.format(new Date(user.created_at))}</td>
              <td>{entry?.plan ? entry.plan + (entry.cycle === 'year' ? ' · Jaarlijks' : ' · Maandelijks') : '—'}</td>
              <td>{entry?.status ? (subscriptionStatus[entry.status] || entry.status) : 'Geen abonnement'}</td>
            </tr>
          })}</tbody>
        </table>
      </div>}
    </section>
  </>
}
