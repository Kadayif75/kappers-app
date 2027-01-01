'use client'
import { Translated } from '@/components/LanguageProvider'

import Image from 'next/image'
import LoadingStatus from '@/components/LoadingStatus'
import { Mail, Pencil, Plus, Search, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import directory from '../diensten/treatments.module.css'
import EmployeeEditor from './EmployeeEditor'
import type { Employee, Invitation, TeamBooking } from './teamTypes'
import styles from './team.module.css'

const euros = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
const monthFormat = new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })
const dateFormat = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Amsterdam' })

export default function TeamWorkspace({
  employees, invitations, bookings, loading = false, teamError = false, bookingError = false,
  onSave, onAdd, onResend, onRemove, onRetry,
}: {
  employees: Employee[]
  invitations: Invitation[]
  bookings: TeamBooking[] | null
  loading?: boolean
  teamError?: boolean
  bookingError?: boolean
  onSave: (employee: Employee, newPhoto?: string | null) => Promise<void>
  onAdd: (name: string, email: string, invite: boolean) => Promise<string>
  onResend: (id: string) => Promise<void>
  onRemove: (id: string, type: 'employee' | 'invitation') => Promise<void>
  onRetry?: () => void
}) {
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState<string>()
  const [view, setView] = useState<'overview' | 'appointments' | 'edit'>('overview')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [inviteDraft, setInviteDraft] = useState(0)
  const [sendEmail, setSendEmail] = useState(true)
  const inviteDialog = useRef<HTMLDialogElement>(null)
  const pending = invitations.find(invite => invite.id === selection)
  const employee = pending ? undefined : employees.find(member => member.id === selection) ?? employees[0]
  const retiree = employee?.is_active === false
  const started = employee?.created_at ? new Date(employee.created_at) : undefined
  const since = started && Number.isFinite(started.getTime()) ? `Medewerker sinds ${monthFormat.format(started)}` : 'Medewerker'
  const search = query.trim().toLocaleLowerCase('nl-NL')
  const visible = (name: string) => name.toLocaleLowerCase('nl-NL').includes(search)
  const matchingEmployees = employees.filter(member => visible(member.name))
  const matchingInvites = invitations.filter(invite => visible(invite.name))
  const appointments = (bookings ?? []).filter(booking => booking.employee_id === employee?.id)
  const currentAppointments = appointments.filter(booking => booking.status !== 'cancelled')
  const priced = currentAppointments.filter(booking => booking.status !== 'no_show' && booking.total_price != null && Number.isFinite(Number(booking.total_price)))
  const total = priced.reduce((sum, booking) => sum + Number(booking.total_price), 0)
  const scores = bookings ? {
    count: currentAppointments.length,
    total,
    average: priced.length ? total / priced.length : 0,
  } : null

  function choose(id: string) {
    setSelection(id)
    setView('overview')
    setError('')
    setNotice('')
  }

  async function save(draft: Employee, newPhoto?: string | null) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await onSave(draft, newPhoto)
      setSelection(draft.id)
      setView('overview')
      setNotice('Medewerker opgeslagen.')
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Opslaan is mislukt. Probeer het opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string, type: 'employee' | 'invitation', name: string) {
    if (!window.confirm(type === 'employee' ? `Wil je ${name} verwijderen?` : `Wil je de uitnodiging voor ${name} intrekken?`)) return
    setBusy(true)
    setError('')
    try {
      await onRemove(id, type)
      setSelection(undefined)
      setView('overview')
      setNotice(type === 'employee' ? 'Medewerker verwijderd.' : 'Uitnodiging ingetrokken.')
    } catch {
      setError('Verwijderen is mislukt. Probeer het opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  async function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const email = String(form.get('email') ?? '').trim().toLowerCase()
    if (!name || (sendEmail && !email)) {
      setError('Vul een naam en e-mailadres in.')
      return
    }
    setBusy(true)
    setError('')
    try {
      setNotice(await onAdd(name, email, sendEmail))
      setQuery('')
      inviteDialog.current?.close()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Medewerker toevoegen is mislukt.')
    } finally {
      setBusy(false)
    }
  }

  async function resend(id: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await onResend(id)
      setNotice('Uitnodiging opnieuw verstuurd.')
    } catch {
      setError('De e-mail kon niet worden verstuurd.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={directory.workspace}>
      <aside className={directory.rail} aria-label="Medewerkerslijst">
        <div className={directory.searchBar}>
          <label><Search size={16} aria-hidden="true" />
            <input aria-label="Zoek medewerker" placeholder="Zoek medewerker" type="search" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <button type="button" className={directory.icon} aria-label="Medewerker toevoegen" title="Medewerker toevoegen" disabled={busy}
            onClick={() => { setError(''); setSendEmail(true); setInviteDraft(draft => draft + 1); inviteDialog.current?.showModal() }}><Plus size={16} /></button>
        </div>
        <ul className={`${directory.list} ${styles.teamList}`}>
          {matchingEmployees.map(member => (
            <li key={member.id}>
              <button type="button" aria-current={member.id === employee?.id ? 'true' : undefined} disabled={busy} onClick={() => choose(member.id)}>
                <TeamAvatar name={member.name} photo={member.photo} size={28} /><span>{member.name}</span>
              </button>
            </li>
          ))}
          {matchingInvites.map(invite => (
            <li key={invite.id}>
              <button type="button" aria-current={invite.id === pending?.id ? 'true' : undefined} disabled={busy} onClick={() => choose(invite.id)}>
                <TeamAvatar name={invite.name} size={28} /><span>{invite.name}</span><small><Translated value={"Uitgenodigd"} /></small>
              </button>
            </li>
          ))}
          {!matchingEmployees.length && !matchingInvites.length && !loading && !teamError ? (
            <li className={directory.note}>{search ? 'Geen medewerkers gevonden.' : 'Nog geen medewerkers.'}</li>
          ) : null}
        </ul>
      </aside>
      <div className={directory.board}>
        {teamError ? <p className={directory.note} role="status"><Translated value={"Het team kon niet worden geladen."} /> <button className={directory.secondary} type="button" onClick={onRetry}><Translated value={"Opnieuw proberen"} /></button></p> : null}
        {employee ? (
          <>
            <header className={styles.profileHeader}>
              <TeamAvatar name={employee.name} photo={employee.photo} size={56} />
              <div className={styles.identity}>
                <div><h1>{employee.name}</h1>
                  {view !== 'edit' ? <span className={styles.badge} data-inactive={retiree}>{retiree ? 'Inactief' : 'Actief'}</span> : null}
                </div>
                <p>{view === 'edit' ? 'Medewerker bewerken' : since}</p>
              </div>
              {view !== 'edit' ? (
                <button type="button" className={styles.edit} onClick={() => { setError(''); setNotice(''); setView('edit') }}>
                  <Pencil size={16} aria-hidden="true" /> <Translated value={"Bewerken"} />
                </button>
              ) : null}
            </header>
            {view === 'edit' ? (
              <>
                <h2 className={styles.profileTab}><Translated value={"Profiel"} /></h2>
                <EmployeeEditor key={employee.id} employee={employee} busy={busy} error={error}
                  onSave={save} onCancel={() => { setError(''); setView('overview') }}
                  onDelete={() => remove(employee.id, 'employee', employee.name)} />
              </>
            ) : (
              <>
                <div className={styles.tabs} role="tablist" aria-label="Medewerker">
                  {['overview', 'appointments'].map(key => (
                    <button type="button" role="tab" id={`team-tab-${key}`} key={key} aria-controls="team-panel"
                      aria-selected={view === key} tabIndex={view === key ? 0 : -1}
                      onKeyDown={event => {
                        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                        event.preventDefault()
                        const next = event.key === 'Home' || (event.key.startsWith('Arrow') && view === 'appointments') ? 'overview' : 'appointments'
                        setView(next)
                        document.getElementById(`team-tab-${next}`)?.focus()
                      }}
                      onClick={() => setView(key === 'overview' ? 'overview' : 'appointments')}>
                      {key === 'overview' ? 'Over' : 'Afspraken'}
                    </button>
                  ))}
                </div>
                <section className={styles.details} role="tabpanel" id="team-panel" aria-labelledby={`team-tab-${view}`}>
                  {view === 'overview' ? (
                    <>
                      {employee.email ? <p className={styles.email}><Mail size={16} aria-hidden="true" /><a href={`mailto:${employee.email}`}>{employee.email}</a></p> : null}
                      {employee.specialty ? <p className={styles.specialty}>{employee.specialty}</p> : null}
                      <dl className={styles.metrics}>
                        <div><dt><Translated value={"Afspraken"} /></dt><dd>{scores?.count ?? '—'}</dd></div>
                        <div><dt><Translated value={"Omzet"} /></dt><dd>{scores ? euros.format(scores.total) : '—'}</dd></div>
                        <div><dt><Translated value={"Gem. omzet"} /></dt><dd>{scores ? euros.format(scores.average) : '—'}</dd></div>
                      </dl>
                    </>
                  ) : (
                    <ul className={styles.appointments}>
                      {[...appointments].sort((a, b) => Date.parse(b.booking_time) - Date.parse(a.booking_time)).map(booking => {
                        const scheduled = new Date(booking.booking_time)
                        return (
                          <li key={booking.id}>
                            <strong>{booking.customer_name}</strong>
                            <span>{booking.service_names}</span>
                            {Number.isFinite(scheduled.getTime()) ? (
                              <time dateTime={booking.booking_time}>{dateFormat.format(scheduled)}</time>
                            ) : null}
                            {booking.status === 'cancelled' ? <span><Translated value={"Geannuleerd"} /></span> : null}
                          </li>
                        )
                      })}
                      {bookings && !appointments.length ? <li><Translated value={"Geen afspraken voor deze medewerker."} /></li> : null}
                    </ul>
                  )}
                  {bookingError ? <p className={directory.note} role="status"><Translated value={"Afspraken konden niet worden geladen."} /></p> : !bookings ? <LoadingStatus className={directory.note}><Translated value={"Afspraken laden…"} /></LoadingStatus> : null}
                </section>
              </>
            )}
          </>
        ) : pending ? (
          <>
            <h1 className={directory.title}>{pending.name}</h1>
            <p className={directory.subtitle}><Translated value={"Uitgenodigd via"} /> {pending.email}</p>
            <div className={styles.inviteAction}>
              <button type="button" className={directory.secondary} disabled={busy}
                onClick={() => { void resend(pending.id) }}><Translated value={"Opnieuw versturen"} /></button>
              <button type="button" className={directory.delete} disabled={busy}
                onClick={() => { void remove(pending.id, 'invitation', pending.name) }}><Translated value={"Uitnodiging intrekken"} /></button>
            </div>
          </>
        ) : (
          <>
            <h1 className={directory.title}><Translated value={"Team"} /></h1>
            {loading ? <LoadingStatus className={directory.note}><Translated value={"Medewerkers laden…"} /></LoadingStatus> : null}
          </>
        )}
        {notice ? <p role="status" className={directory.note}>{notice}</p> : null}
        {error && view !== 'edit' ? <p role="alert" className={directory.error}>{error}</p> : null}
      </div>
      <dialog ref={inviteDialog} className={`${directory.dialog} ${styles.inviteDialog}`} aria-labelledby="team-invite-title">
        <form key={inviteDraft} onSubmit={submitInvite}>
          <header><h2 id="team-invite-title"><Translated value={"Medewerker toevoegen"} /></h2>
            <button className={directory.icon} type="button" aria-label="Sluiten" disabled={busy} onClick={() => inviteDialog.current?.close()}><X size={16} /></button>
          </header>
          <label><Translated value={"Naam"} /><input name="name" required disabled={busy} /></label>
          <label><Translated value={"E-mailadres"} />{sendEmail ? '' : ' (optioneel)'}<input type="email" name="email" required={sendEmail} disabled={busy} /></label>
          <label className={styles.emailChoice}>
            <input type="checkbox" checked={sendEmail} disabled={busy} onChange={event => setSendEmail(event.target.checked)} />
            <Translated value={"Uitnodigen voor een eigen account"} />
          </label>
          {error ? <p role="alert" className={directory.error}>{error}</p> : null}
          <button type="submit" className={directory.primary} disabled={busy}>{busy ? 'Bezig…' : sendEmail ? 'Uitnodigen' : 'Toevoegen'}</button>
        </form>
      </dialog>
    </main>
  )
}

function TeamAvatar({ name, photo, size }: { name: string; photo?: string; size: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
  return (
    <span className={styles.avatar} data-large={size > 28} style={{ width: size, height: size }} aria-hidden="true">
      {photo ? <Image src={photo} alt="" width={size} height={size} loading="lazy" unoptimized /> : initials}
    </span>
  )
}
