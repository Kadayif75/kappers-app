'use client'
import { Translated } from '@/components/LanguageProvider'

import Link from 'next/link'
import { ExternalLink, Pencil, Plus } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import type { Salon } from '@/lib/supabase/management'
import { ALL_COUNTRIES } from '@/components/PhoneInput'
import { isSalonName, salonNameError } from '@/lib/inputValidation'
import shell from '../barbr.module.css'
import styles from './locations.module.css'
import form from '../instellingen/settings.module.css'
import { addLocation, renameLocation, selectLocation } from './actions'

const countries = [...ALL_COUNTRIES].sort((a, b) => a.name.localeCompare(b.name, 'nl'))

export default function Locations({ locations, active }: {
  locations: (Salon & { address?: string; canRename: boolean })[]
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
  const renameDialog = useRef<HTMLDialogElement>(null)
  const [editing, setEditing] = useState<Salon | null>(null)
  const [renameError, setRenameError] = useState('')
  const [notice, setNotice] = useState('')
  const [savingName, setSavingName] = useState(false)

  const slug = customSlug ?? name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100).replace(/-+$/g, '')

  async function changeLocation(id: string) {
    setBusy(true)
    try {
      await selectLocation(id)
      window.location.assign('/admin/dashboard?eigen=1')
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
      else window.location.assign(firstSalon ? '/admin/dashboard?eigen=1' : '/admin/locaties')
    } catch {
      setError('De locatie kon niet worden aangemaakt.')
    } finally {
      setBusy(false)
    }
  }

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing || savingName) return
    setRenameError('')
    setSavingName(true)
    try {
      const problem = await renameLocation(editing.id, new FormData(event.currentTarget))
      if (problem) {
        setRenameError(problem)
        return
      }
      setNotice('Salonnaam gewijzigd.')
      renameDialog.current?.close()
    } catch {
      setRenameError('De salonnaam kon niet worden opgeslagen. Probeer het opnieuw.')
    } finally {
      setSavingName(false)
    }
  }

  const locationForm = (
    <form onSubmit={add}>
      {!firstSalon && <h2 id="create-location-title"><Translated value={"Nieuwe barbershop"} /></h2>}
      <label className={form.field}><Translated value={"Salonnaam"} /><input className={form.input} name="name" autoComplete="organization"
        required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
      <label className={form.field}><Translated value={"Boekingslink"} /><input className={form.input} name="slug" required maxLength={100}
        autoCapitalize="none" spellCheck={false} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug}
        onChange={event => setCustomSlug(event.target.value.toLowerCase())} placeholder="bijv. salon-centrum" /></label>
      <details className={styles.details}>
        <summary><Translated value={"Bedrijfsgegevens (optioneel)"} /></summary>
        <label className={form.field}><Translated value={"Adres"} /><input className={form.input} name="address" autoComplete="street-address" maxLength={180} /></label>
        <label className={form.field}><Translated value={"Land"} /><select className={form.input} name="country" value={country}
          onChange={event => setCountry(event.target.value)}>
          {countries.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
        </select></label>
        <label className={form.field}><Translated value={"Telefoonnummer"} /><input className={form.input} name="phone" type="tel" autoComplete="tel" maxLength={40} /></label>
        {firstSalon && <label className={form.field}>{country === 'NL' ? 'KvK-nummer' : 'Registratienummer'}
          <input className={form.input} name="companyNumber" maxLength={country === 'NL' ? 8 : 32} /></label>}
      </details>
      {error ? <p role="alert" className={form.error}>{error}</p> : null}
      <div className={form.dialogActions}>
        {firstSalon ? <Link className={form.secondary} href="/admin/abonnement?start=1"><Translated value={"Abonnement bekijken"} /></Link>
          : <button type="button" disabled={busy} className={form.secondary} onClick={() => dialog.current?.close()}><Translated value={"Annuleren"} /></button>}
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
              <div className={styles.cardHeading}>
                <div><h2>{item.name}</h2>{item.address ? <p>{item.address}</p> : null}</div>
                {item.canRename && <button type="button" className={styles.rename}
                  aria-label={`Naam wijzigen van ${item.name}`} onClick={() => {
                    setEditing(item)
                    setRenameError('')
                    setNotice('')
                    renameDialog.current?.showModal()
                  }}><Pencil size={14} aria-hidden="true" /><span><Translated value={"Naam wijzigen"} /></span></button>}
              </div>
              <div className={styles.cardFooter}>
                {item.id === active ? <span><Translated value={"Actief"} /></span> : <button className={form.secondary} disabled={busy}
                  onClick={() => changeLocation(item.id)}><Translated value={"Selecteren"} /></button>}
                <Link href={`/${encodeURIComponent(item.slug)}`}><Translated value={"Boekingspagina"} /> <ExternalLink size={12} /></Link>
              </div>
            </article>
          ))}
          <button type="button" className={styles.add} disabled={busy} onClick={() => { setError(''); dialog.current?.showModal() }}>
            <Plus size={20} aria-hidden="true" /><strong><Translated value={"Nieuwe barbershop"} /></strong>
          </button>
        </div>
        {selectError ? <p role="alert" className={form.error}>{selectError}</p> : null}
        {notice && <p role="status" className={styles.status}>{notice}</p>}
        <dialog ref={dialog} className={form.dialog} aria-labelledby="create-location-title">{locationForm}</dialog>
        <dialog ref={renameDialog} className={form.dialog} aria-labelledby="rename-location-title"
          onClose={() => setEditing(null)} onCancel={event => { if (savingName) event.preventDefault() }}>
          {editing && <form onSubmit={rename}>
            <h2 id="rename-location-title"><Translated value={"Salonnaam wijzigen"} /></h2>
            <p><Translated value={"De boekingslink en insluitlink volgen de nieuwe naam. Eerder gedeelde links blijven werken."} /></p>
            <label className={form.field}><Translated value={"Salonnaam"} />
              <input className={form.input} name="name" autoComplete="organization" defaultValue={editing.name}
                maxLength={100} required autoFocus disabled={savingName} />
            </label>
            {renameError && <p role="alert" className={form.error}>{renameError}</p>}
            <div className={form.dialogActions}>
              <button type="button" className={form.secondary} disabled={savingName}
                onClick={() => renameDialog.current?.close()}><Translated value={"Annuleren"} /></button>
              <button className={form.primary} disabled={savingName}>{savingName ? 'Opslaan…' : 'Opslaan'}</button>
            </div>
          </form>}
        </dialog>
      </>}
    </main>
  )
}
