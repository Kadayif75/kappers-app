'use client'

import Link from 'next/link'
import { ExternalLink, Plus } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import type { Salon } from '@/lib/supabase/management'
import { ALL_COUNTRIES } from '@/components/PhoneInput'
import { isSalonName, salonNameError } from '@/lib/inputValidation'
import shell from '../barbr.module.css'
import styles from './locations.module.css'
import form from '../instellingen/settings.module.css'
import { addLocation, selectLocation } from './actions'

const countries = [...ALL_COUNTRIES].sort((a, b) => a.name.localeCompare(b.name, 'nl'))

export default function Locations({ locations, active }: {
  locations: (Salon & { address?: string })[]
  active?: string
}) {
  const firstSalon = locations.length === 0
  const [selectError, setSelectError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [customSlug, setCustomSlug] = useState<string>()
  const [country, setCountry] = useState('NL')
  const dialog = useRef<HTMLDialogElement>(null)

  const slug = customSlug ?? name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100).replace(/-+$/g, '')

  async function changeLocation(id: string) {
    setBusy(true)
    try {
      await selectLocation(id)
      window.location.assign('/admin/dashboard')
    } catch {
      setSelectError('Wisselen van locatie is mislukt.')
      setBusy(false)
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!isSalonName(name)) {
      setError(salonNameError)
      return
    }
    setBusy(true)
    try {
      const problem = await addLocation(new FormData(event.currentTarget))
      if (problem) setError(problem)
      else window.location.assign(firstSalon ? '/admin/dashboard' : '/admin/locaties')
    } catch {
      setError('De locatie kon niet worden aangemaakt.')
    } finally {
      setBusy(false)
    }
  }

  const locationForm = (
    <form onSubmit={add}>
      {!firstSalon && <h2 id="create-location-title">Nieuwe barbershop</h2>}
      <label className={form.field}>Salonnaam<input className={form.input} name="name" autoComplete="organization"
        required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
      <label className={form.field}>Boekingslink<input className={form.input} name="slug" required maxLength={100}
        autoCapitalize="none" spellCheck={false} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug}
        onChange={event => setCustomSlug(event.target.value.toLowerCase())} placeholder="bijv. salon-centrum" /></label>
      <details className={styles.details}>
        <summary>Bedrijfsgegevens (optioneel)</summary>
        <label className={form.field}>Adres<input className={form.input} name="address" autoComplete="street-address" maxLength={180} /></label>
        <label className={form.field}>Land<select className={form.input} name="country" value={country}
          onChange={event => setCountry(event.target.value)}>
          {countries.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
        </select></label>
        <label className={form.field}>Telefoonnummer<input className={form.input} name="phone" type="tel" autoComplete="tel" maxLength={40} /></label>
        {firstSalon && <label className={form.field}>{country === 'NL' ? 'KvK-nummer' : 'Registratienummer'}
          <input className={form.input} name="companyNumber" maxLength={country === 'NL' ? 8 : 32} /></label>}
      </details>
      {error ? <p role="alert" className={form.error}>{error}</p> : null}
      <div className={form.dialogActions}>
        {firstSalon ? <Link className={form.secondary} href="/admin/abonnement?start=1">Pakket bekijken</Link>
          : <button type="button" disabled={busy} className={form.secondary} onClick={() => dialog.current?.close()}>Annuleren</button>}
        <button disabled={busy} className={form.primary}>{busy ? 'Even geduld…' : firstSalon ? 'Salon koppelen' : 'Toevoegen'}</button>
      </div>
    </form>
  )

  return (
    <main className={`${shell.overview} ${styles.content}`}>
      <header>
        <h1>{firstSalon ? 'Koppel je salon' : 'Locaties'}</h1>
        <p>{firstSalon ? 'Richt je salon alvast in. Klanten kunnen online boeken zodra je abonnement actief is.'
          : 'Beheer je barbershops en boekingspagina’s.'}</p>
      </header>
      {firstSalon ? <section className={styles.firstSalon}>{locationForm}</section> : <>
        <div className={styles.cards}>
          {locations.map(item => (
            <article className={styles.card} key={item.id}>
              <div><h2>{item.name}</h2>{item.address ? <p>{item.address}</p> : null}</div>
              <div className={styles.cardFooter}>
                {item.id === active ? <span>Actief</span> : <button className={form.secondary} disabled={busy}
                  onClick={() => changeLocation(item.id)}>Selecteren</button>}
                <Link href={`/${encodeURIComponent(item.slug)}`}>Boekingspagina <ExternalLink size={12} /></Link>
              </div>
            </article>
          ))}
          <button type="button" className={styles.add} disabled={busy} onClick={() => { setError(''); dialog.current?.showModal() }}>
            <Plus size={20} aria-hidden="true" /><strong>Nieuwe barbershop</strong>
          </button>
        </div>
        {selectError ? <p role="alert" className={form.error}>{selectError}</p> : null}
        <dialog ref={dialog} className={form.dialog} aria-labelledby="create-location-title">{locationForm}</dialog>
      </>}
    </main>
  )
}
