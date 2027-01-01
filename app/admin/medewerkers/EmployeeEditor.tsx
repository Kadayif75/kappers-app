'use client'
import { Translated } from '@/components/LanguageProvider'

import Image from 'next/image'
import { ImagePlus, Trash2 } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import directory from '../diensten/treatments.module.css'
import type { Employee } from './teamTypes'
import styles from './team.module.css'

const days = ['Zo', 'Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za']

export default function EmployeeEditor({
  employee, busy, error, onSave, onCancel, onDelete,
}: {
  employee: Employee
  busy: boolean
  error: string
  onSave: (employee: Employee, newPhoto?: string | null) => Promise<void>
  onCancel: () => void
  onDelete: () => Promise<void>
}) {
  const [photo, setPhoto] = useState(employee.photo)
  const [readingPhoto, setReadingPhoto] = useState(false)
  const [changed, setChanged] = useState(false)
  const [formError, setFormError] = useState('')
  const photoInput = useRef<HTMLInputElement>(null)
  const photoLabel = useId()
  const [first, ...last] = employee.name.trim().split(/\s+/)

  async function choosePhoto(file: File | undefined) {
    if (!file) return
    setFormError('')
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setFormError('Kies een JPG-, PNG-, WebP- of AVIF-bestand van maximaal 5 MB.')
      return
    }

    setReadingPhoto(true)
    try {
      const bitmap = await createImageBitmap(file)
      const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new Error()
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      setPhoto(canvas.toDataURL('image/jpeg', 0.88))
      setChanged(true)
    } catch {
      setFormError('De foto kon niet worden geopend.')
    } finally {
      setReadingPhoto(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || readingPhoto) return
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '').trim()
    if (!field('firstName')) {
      setFormError('Vul de voornaam in.')
      return
    }
    const name = [field('firstName'), field('lastName')].filter(Boolean).join(' ')
    const experience = field('experience')
    if (field('start') >= field('end')) {
      setFormError('De eindtijd moet na de starttijd liggen.')
      return
    }
    setFormError('')
    await onSave({
      ...employee,
      name,
      is_active: form.has('active'),
      start_time: field('start'),
      end_time: field('end'),
      slot_duration: Number(form.get('slotDuration')),
      working_days: form.getAll('workday').map(Number),
      shown_on_page: form.has('shown'),
      email: field('email'),
      phone: field('phone'),
      specialty: field('specialty'),
      experience: experience ? Number(experience) : undefined,
    }, photo === employee.photo ? undefined : photo ?? null)
  }

  return (
    <form className={styles.profileForm} onSubmit={submit}
      onChange={() => setChanged(true)} onKeyDown={event => {
        if (event.key === 'Escape' && !busy) onCancel()
      }}>
      <p className={styles.intro}><Translated value={"Wijzig de gegevens en status van"} /> {employee.name}</p>
      <fieldset disabled={busy}>
        <div className={styles.switches}>
          <label><input name="active" type="checkbox" role="switch" defaultChecked={employee.is_active !== false} /><span aria-hidden="true" /><Translated value={"Actief"} /></label>
          <label><input name="shown" type="checkbox" role="switch" defaultChecked={employee.shown_on_page ?? true} /><span aria-hidden="true" /><Translated value={"Toon op pagina"} /></label>
        </div>
        <div className={styles.portraitField}>
          <p id={photoLabel}><Translated value={"Portretfoto"} /></p>
          <div className={styles.portrait} role="group" aria-labelledby={photoLabel}>
            {photo ? <Image src={photo} alt={`Portret van ${employee.name}`} fill sizes="256px" unoptimized /> : <ImagePlus size={32} aria-hidden="true" />}
            <div className={styles.photoActions}>
              <button type="button" onClick={() => photoInput.current?.click()} disabled={readingPhoto}>{photo ? 'Vervangen' : 'Foto kiezen'}</button>
              {photo ? (
                <button type="button" aria-label="Portretfoto verwijderen" disabled={readingPhoto} onClick={() => {
                  setPhoto(undefined)
                  setChanged(true)
                  setFormError('')
                }}><Trash2 size={15} /></button>
              ) : null}
            </div>
            <input ref={photoInput} type="file" hidden accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={event => { void choosePhoto(event.target.files?.[0]); event.target.value = '' }} />
          </div>
        </div>
        <div className={styles.fields}>
          <label><Translated value={"Voornaam"} /><input name="firstName" required defaultValue={first} /></label>
          <label><Translated value={"Achternaam"} /><input name="lastName" defaultValue={last.join(' ')} /></label>
          <label><Translated value={"Contactadres"} /><input name="email" type="email" defaultValue={employee.email ?? ''} /></label>
          <label><Translated value={"Telefoonnummer"} /><input name="phone" type="tel" defaultValue={employee.phone ?? ''} /></label>
          <label><Translated value={"Specialiteit"} /><input name="specialty" defaultValue={employee.specialty ?? ''} /></label>
          <label><Translated value={"Ervaring (jaren)"} /><input name="experience" type="number" step="1" min="0" defaultValue={employee.experience ?? ''} /></label>
        </div>
        <details className={styles.schedule}>
          <summary><Translated value={"Werktijden"} /></summary>
          <div className={styles.fields}>
            <label><Translated value={"Starttijd"} /><input name="start" type="time" defaultValue={(employee.start_time || '09:00').slice(0, 5)} required /></label>
            <label><Translated value={"Eindtijd"} /><input name="end" type="time" defaultValue={(employee.end_time || '18:00').slice(0, 5)} required /></label>
            <label><Translated value={"Sessieduur in minuten"} /><input name="slotDuration" type="number" min="1" max="1440" step="1" defaultValue={employee.slot_duration || 30} required /></label>
          </div>
          <div className={styles.workdays} role="group" aria-label="Werkdagen">
            {days.map((day, index) => (
              <label key={day}><input name="workday" type="checkbox" value={index} defaultChecked={employee.working_days?.includes(index)} />{day}</label>
            ))}
          </div>
        </details>
      </fieldset>
      <footer className={styles.save}>
        <button type="submit" className={directory.primary} disabled={busy || readingPhoto}>{busy ? 'Opslaan…' : 'Opslaan'}</button>
        {changed ? <button type="button" className={directory.secondary} disabled={busy} onClick={onCancel}><Translated value={"Annuleren"} /></button> : null}
      </footer>
      {formError || error ? <p className={directory.error} role="alert">{formError || error}</p> : null}
      <details className={styles.more}>
        <summary><Translated value={"Meer profielopties"} /></summary>
        <button type="button" className={directory.delete} disabled={busy} onClick={() => { void onDelete() }}><Translated value={"Medewerker verwijderen"} /></button>
      </details>
    </form>
  )
}
