'use client'

import Link from 'next/link'
import { ExternalLink, Plus } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import type { Salon } from '@/lib/supabase/management'
import shell from '../barbr.module.css'
import styles from './locations.module.css'
import form from '../instellingen/settings.module.css'
import { addLocation, selectLocation } from './actions'

export default function Locations({ locations, active }: {
  locations: (Salon & { address?: string })[]
  active?: string
}) {
  const [selectError, setSelectError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)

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
    setBusy(true)
    try {
      const problem = await addLocation(new FormData(event.currentTarget))
      if (problem) setError(problem)
      else window.location.assign('/admin/locaties')
    } catch {
      setError('De locatie kon niet worden aangemaakt.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={`${shell.overview} ${styles.content}`}>
      <header><h1>Locaties</h1><p>Beheer je barbershops en boekingspagina&apos;s.</p></header>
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
          <Plus size={20} /><strong>Nieuwe barbershop</strong>
        </button>
      </div>
      {selectError ? <p role="alert" className={form.error}>{selectError}</p> : null}
      <dialog ref={dialog} className={form.dialog} aria-labelledby="create-location-title">
        <form onSubmit={add}>
          <h2 id="create-location-title">Nieuwe barbershop</h2>
          <label className={form.field}>Naam<input className={form.input} name="name" required maxLength={100} /></label>
          <label className={form.field}>Adres<input className={form.input} name="address" maxLength={180} /></label>
          <label className={form.field}>Boekingslink<input className={form.input} name="slug" required maxLength={100} placeholder="bijv. salon-centrum" /></label>
          {error ? <p role="alert" className={form.error}>{error}</p> : null}
          <div className={form.dialogActions}>
            <button type="button" disabled={busy} className={form.secondary} onClick={() => dialog.current?.close()}>Annuleren</button>
            <button disabled={busy} className={form.primary}>Toevoegen</button>
          </div>
        </form>
      </dialog>
    </main>
  )
}
