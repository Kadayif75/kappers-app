'use client'
import { Translated } from '@/components/LanguageProvider'

import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Info, Plus, Search, X } from 'lucide-react'
import LoadingStatus from '@/components/LoadingStatus'
import type { Service, ServicePayload } from '@/lib/types'
import styles from './treatments.module.css'

type Employee = { id: string; name: string }

const tabs = [
  { id: 'general', name: 'Algemeen' },
  { id: 'price', name: 'Prijs & betaling' },
  { id: 'team', name: 'Medewerkers' },
  { id: 'danger', name: 'Gevarenzone' },
] as const

type Tab = typeof tabs[number]['id']

export default function TreatmentWorkspace({
  services, onSave, onDelete, loading = false, loadError = false, onRetry, employees,
}: {
  services: Service[]
  onSave: (id: string | null, draft: ServicePayload) => Promise<Service>
  onDelete: (id: string) => Promise<void>
  loading?: boolean
  loadError?: boolean
  onRetry?: () => void
  employees: Employee[]
}) {
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const ordered = [...services].sort((a, b) => a.name.localeCompare(b.name, 'nl-NL'))
  const search = query.trim().toLocaleLowerCase('nl-NL')
  const filtered = ordered.filter(service => service.name.toLocaleLowerCase('nl-NL').includes(search))
  const creating = selection === 'new'
  const current = creating ? undefined : ordered.find(service => service.id === selection) ?? ordered[0]

  function choose(id: string) {
    setStatus('')
    setSelection(id)
  }

  async function save(draft: ServicePayload) {
    setBusy(true)
    setStatus('')
    try {
      const saved = await onSave(current?.id ?? null, draft)
      if (creating) setQuery('')
      setSelection(saved.id)
      setStatus('Behandeling opgeslagen.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!current) return
    setBusy(true)
    setStatus('')
    try {
      await onDelete(current.id)
      setSelection(null)
      setStatus('Behandeling verwijderd.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={styles.workspace}>
      <aside className={styles.rail} aria-label="Behandelingenlijst">
        <div className={styles.searchBar}>
          <label>
            <Search size={16} aria-hidden="true" />
            <input aria-label="Zoek behandeling" placeholder="Zoek behandeling" type="search" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <button type="button" className={styles.icon} aria-label="Nieuwe behandeling" title="Nieuwe behandeling"
            disabled={busy} onClick={() => choose('new')}><Plus size={16} /></button>
        </div>
        <ul className={styles.list}>
          {filtered.map(service => (
            <li key={service.id}>
              <button type="button" aria-current={current?.id === service.id ? 'true' : undefined}
                disabled={busy} onClick={() => choose(service.id)}>
                <span>{service.name}</span><small>{service.duration} <Translated value={"min"} /></small>
              </button>
            </li>
          ))}
          {!filtered.length && !loading && !loadError ? (
            <li className={styles.note}>{search ? 'Geen behandelingen gevonden.' : 'Nog geen behandelingen.'}</li>
          ) : null}
        </ul>
      </aside>
      <div className={styles.board}>
        {loadError ? (
          <p role="status" className={styles.note}>
            <Translated value={"De behandelingen konden niet worden geladen."} /> <button type="button" className={styles.secondary} onClick={onRetry}><Translated value={"Opnieuw proberen"} /></button>
          </p>
        ) : null}
        {creating || current ? (
          <TreatmentEditor key={current?.id ?? 'new'} treatment={current} employees={employees}
            busy={busy} onSave={save} onDelete={remove} status={status} />
        ) : (
          <>
            <h1 className={styles.title}><Translated value={"Behandelingen"} /></h1>
            {status ? <p className={styles.note} role="status">{status}</p> : null}
            {loading ? <LoadingStatus className={styles.note}><Translated value={"Behandelingen laden…"} /></LoadingStatus> : !loadError ? (
              <button type="button" className={styles.primary} onClick={() => choose('new')}><Translated value={"Nieuwe behandeling"} /></button>
            ) : null}
          </>
        )}
      </div>
    </main>
  )
}

function TreatmentEditor({
  treatment, employees, busy, onSave, onDelete, status,
}: {
  treatment?: Service
  employees: Employee[]
  busy: boolean
  onSave: (draft: ServicePayload) => Promise<void>
  onDelete: () => Promise<void>
  status: string
}) {
  const [tab, setTab] = useState<Tab>('general')
  const [name, setName] = useState(treatment?.name ?? '')
  const [price, setPrice] = useState(treatment ? String(treatment.price) : '')
  const [duration, setDuration] = useState(String(treatment?.duration ?? 30))
  const [description, setDescription] = useState(treatment?.description ?? '')
  const [active, setActive] = useState(treatment?.active ?? true)
  const [reminder, setReminder] = useState(String(treatment?.reminder_days ?? 0))
  const [employeeIds, setEmployeeIds] = useState(treatment?.employee_ids ?? [])
  const [error, setError] = useState('')
  const confirmation = useRef<HTMLDialogElement>(null)
  const id = useId()
  const accessibleTabs = treatment ? tabs : tabs.slice(0, 1)

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    const last = accessibleTabs.length - 1
    let target: number
    switch (event.key) {
      case 'ArrowLeft': target = currentIndex === 0 ? last : currentIndex - 1; break
      case 'ArrowRight': target = currentIndex === last ? 0 : currentIndex + 1; break
      case 'Home': target = 0; break
      case 'End': target = last; break
      default: return
    }
    event.preventDefault()
    setTab(accessibleTabs[target].id)
    document.getElementById(`${id}-tab-${accessibleTabs[target].id}`)?.focus()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const minutes = Number(duration)
    const euros = Number(price)
    const days = Number(reminder)
    if (!name.trim() || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440 ||
      price.trim() === '' || !Number.isFinite(euros) || euros < 0 ||
      !Number.isInteger(days) || days < 0) {
      setError('Controleer de naam, duur, prijs en herboekingsherinnering.')
      return
    }
    try {
      await onSave({
        name: name.trim(), price: euros, duration: minutes,
        description, active, reminder_days: days,
        employee_ids: employeeIds.filter(id => employees.some(employee => employee.id === id)),
      })
    } catch {
      setError('Opslaan is mislukt. Probeer het opnieuw.')
    }
  }

  async function confirmDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await onDelete()
      confirmation.current?.close()
    } catch {
      confirmation.current?.close()
      setError('Verwijderen is mislukt. Probeer het opnieuw.')
    }
  }

  const priceField = (
    <div className={styles.field}>
      <label htmlFor={`${id}-price`}><Translated value={"Prijs"} /></label>
      <div className={styles.unit}>
        <input id={`${id}-price`} type="number" min="0" step="0.01" value={price} onChange={event => setPrice(event.target.value)} required />
        <span>€</span>
      </div>
    </div>
  )

  return (
    <>
      <h1 className={styles.title}>{treatment?.name ?? 'Nieuwe behandeling'}</h1>
      <p className={styles.subtitle}>{treatment ? 'Behandeling bewerken' : 'Behandeling toevoegen'}</p>
      <div className={styles.tabs} role="tablist" aria-label="Behandelinginstellingen">
        {accessibleTabs.map(({ id: key, name: label }, index) => (
          <button key={key} type="button" role="tab" id={`${id}-tab-${key}`} aria-controls={`${id}-panel`}
            aria-selected={tab === key} tabIndex={tab === key ? 0 : -1}
            onKeyDown={event => handleTabKey(event, index)} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      <div className={styles.editor} role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${tab}`}>
        {tab === 'danger' ? (
          <div className={styles.danger}>
            <h2><Translated value={"Behandeling verwijderen"} /></h2>
            <p><Translated value={"Verwijder deze behandeling uit het aanbod van je salon."} /></p>
            <button type="button" className={styles.delete} disabled={busy} onClick={() => confirmation.current?.showModal()}><Translated value={"Verwijderen"} /></button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <fieldset disabled={busy}>
              {tab === 'general' ? (
                <>
                  <div className={styles.activeRow}>
                    <label className={styles.toggle}>
                      <input type="checkbox" role="switch" checked={active} onChange={event => setActive(event.target.checked)} />
                      <span className={styles.track} aria-hidden="true" />
                      <Translated value={"Actieve behandeling"} />
                    </label>
                    <span title="Een actieve behandeling staat in het aanbod."><Info size={15} aria-hidden="true" /></span>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor={`${id}-name`}><Translated value={"Naam"} /></label>
                    <input id={`${id}-name`} value={name} onChange={event => setName(event.target.value)} required />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor={`${id}-description`}><Translated value={"Beschrijving"} /></label>
                    <textarea id={`${id}-description`} value={description} onChange={event => setDescription(event.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <div><label htmlFor={`${id}-duration`}><Translated value={"Duur"} /></label><p id={`${id}-duration-hint`}><Translated value={"Geplande tijd per afspraak."} /></p></div>
                    <div className={styles.unit}>
                      <input id={`${id}-duration`} type="number" min="1" max="1440" step="1" aria-describedby={`${id}-duration-hint`}
                        value={duration} onChange={event => setDuration(event.target.value)} required />
                      <span><Translated value={"min"} /></span>
                    </div>
                  </div>
                  <div className={styles.field}>
                    <div><label htmlFor={`${id}-reminder`}><Translated value={"Herboekingsherinnering"} /></label><p id={`${id}-reminder-hint`}><Translated value={"Dagen na afspraak. 0 = uit."} /></p></div>
                    <div className={styles.unit}>
                      <input id={`${id}-reminder`} type="number" min="0" step="1" aria-describedby={`${id}-reminder-hint`}
                        value={reminder} onChange={event => setReminder(event.target.value)} />
                      <span><Translated value={"dagen"} /></span>
                    </div>
                  </div>
                  {!treatment ? priceField : null}
                </>
              ) : null}
              {tab === 'price' ? priceField : null}
              {tab === 'team' ? (
                <div className={styles.team}>
                  <p className={styles.note}><Translated value={"Laat de selectie leeg om deze behandeling bij alle medewerkers aan te bieden."} /></p>
                  {employees.length ? employees.map(employee => (
                    <label key={employee.id}>
                      <input type="checkbox" checked={employeeIds.includes(employee.id)} onChange={event => {
                        const checked = event.target.checked
                        setEmployeeIds(current => checked ? [...current, employee.id] : current.filter(id => id !== employee.id))
                      }} />
                      {employee.name}
                    </label>
                  )) : <p className={styles.note}><Translated value={"Voeg eerst een medewerker toe via Team."} /></p>}
                </div>
              ) : null}
            </fieldset>
            <footer className={styles.footer}>
              <button className={styles.primary} type="submit" disabled={busy}>{busy ? 'Opslaan…' : 'Opslaan'}</button>
              {status && !error ? <span role="status">{status}</span> : null}
            </footer>
          </form>
        )}
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
      </div>
      <dialog ref={confirmation} className={styles.dialog} aria-labelledby={`${id}-delete`}>
        <form onSubmit={confirmDelete}>
          <header><h2 id={`${id}-delete`}><Translated value={"Behandeling verwijderen"} /></h2>
            <button type="button" className={styles.icon} aria-label="Sluiten" disabled={busy} onClick={() => confirmation.current?.close()}><X size={16} /></button>
          </header>
          <p><Translated value={"Wil je ‘"} />{treatment?.name}<Translated value={"’ verwijderen?"} /></p>
          <button type="submit" className={styles.delete} disabled={busy}>{busy ? 'Verwijderen…' : 'Verwijderen'}</button>
        </form>
      </dialog>
    </>
  )
}
