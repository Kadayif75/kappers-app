'use client'

import { useState, type FormEvent } from 'react'
import useSWR from 'swr'
import { CalendarDays, Copy, RefreshCw } from 'lucide-react'
import { Translated } from '@/components/LanguageProvider'
import { useAdminSalon } from '../AdminSalonProvider'
import { apiFetch } from '@/services/http'
import styles from './calendarConnections.module.css'

type EmployeeCalendar = {
  id: string; name: string; active: boolean; shared: boolean
  external: { host: string; syncedAt: string | null; failedAt: string | null } | null
}

export default function CalendarConnections() {
  const { salonId } = useAdminSalon()
  const [employeeId, setEmployeeId] = useState('')
  const [url, setUrl] = useState('')
  const [issued, setIssued] = useState<{ employeeId: string; url: string }>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [problem, setProblem] = useState('')
  const { data: employees, error, mutate } = useSWR(['calendar-connections', salonId], async () => {
    const result = await apiFetch(`/api/calendar/connections?${new URLSearchParams({ salon: salonId })}`, { cache: 'no-store' })
    const payload = await result.json()
    if (!result.ok) throw new Error(payload.error || 'Agenda-instellingen konden niet worden geladen.')
    return payload.employees as EmployeeCalendar[]
  })
  const employee = employees?.find(person => person.id === employeeId) ?? employees?.[0]
  const link = issued?.employeeId === employee?.id ? issued?.url : undefined
  const formatter = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Amsterdam' })

  async function act(action: 'issue' | 'revoke' | 'connect' | 'disconnect' | 'refresh') {
    if (!employee || busy) return
    if (action === 'issue' && employee.shared && !window.confirm('De vorige agendalink vervalt. Nieuwe link maken?')) return
    if (action === 'revoke' && !window.confirm('De gedeelde agendalink werkt hierna niet meer. Intrekken?')) return
    if (action === 'disconnect' && !window.confirm('BARBR geeft de geblokkeerde tijden uit deze agenda vrij. Loskoppelen?')) return
    setBusy(true)
    setProblem('')
    setNotice('')
    try {
      const result = await apiFetch('/api/calendar/connections', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salonId, employeeId: employee.id, action, ...(action === 'connect' && { url }) }),
      })
      const payload = await result.json()
      if (!result.ok) throw new Error(payload.error || 'De agenda kon niet worden bijgewerkt.')
      if (action === 'issue') setIssued({ employeeId: employee.id, url: payload.url })
      if (action === 'revoke') setIssued(undefined)
      if (action === 'connect' || action === 'disconnect') setUrl('')
      setNotice({
        issue: 'De nieuwe agendalink is klaar om te kopiëren.', revoke: 'De gedeelde agendalink is ingetrokken.',
        connect: 'De externe agenda is gekoppeld.', disconnect: 'De externe agenda is losgekoppeld.',
        refresh: 'De externe agenda is vernieuwd.',
      }[action])
      await mutate()
    } catch (issue) {
      setProblem(issue instanceof Error ? issue.message : 'De agenda kon niet worden bijgewerkt.')
      void mutate()
    } finally { setBusy(false) }
  }

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setNotice('Agendalink gekopieerd.')
      setProblem('')
    } catch { setProblem('Selecteer de link om hem handmatig te kopiëren.') }
  }

  if (error) return <p role="alert">{error instanceof Error ? error.message : 'Agenda-instellingen konden niet worden geladen.'}</p>
  if (!employees) return <p role="status"><Translated value="Agenda-instellingen laden…" /></p>
  if (!employee) return <p><Translated value="Voeg eerst een medewerker aan deze vestiging toe." /></p>
  const external = employee.external

  return <div className={styles.stack}>
    <label className={styles.field}><Translated value="Medewerker" />
      <select value={employee.id} disabled={busy} onChange={event => {
        setEmployeeId(event.target.value); setUrl(''); setNotice(''); setProblem(''); setIssued(undefined)
      }}>
        {employees.map(person => <option value={person.id} key={person.id}>{person.name}{person.active ? '' : ' (inactief)'}</option>)}
      </select>
    </label>
    <section className={styles.card}>
      <h2><CalendarDays size={17} aria-hidden="true" /> <Translated value="BARBR-planning in je agenda" /></h2>
      <p>Abonneer je via de link in Apple Agenda, Outlook, Google Agenda of een andere iCal-app. Je agenda-app bepaalt wanneer wijzigingen zichtbaar zijn. De link toont alleen bezette tijden, zonder klantgegevens.</p>
      <div className={styles.actions}>
        <button type="button" className="button button-primary" disabled={busy || !employee.active} onClick={() => void act('issue')}>
          {employee.shared ? 'Nieuwe agendalink maken' : 'Agendalink maken'}
        </button>
        {employee.shared && <button type="button" className="button" disabled={busy} onClick={() => void act('revoke')}>Agendalink intrekken</button>}
      </div>
      {employee.shared && !link && <p>Een nieuwe link maakt de eerder gedeelde link ongeldig.</p>}
      {link && <label className={styles.field}>Persoonlijke agendalink
        <span className={styles.actions}>
          <input value={link} readOnly onFocus={event => event.currentTarget.select()} />
          <button type="button" className="button" onClick={() => void copy()}><Copy size={14} aria-hidden="true" /> Kopiëren</button>
        </span>
      </label>}
    </section>
    <section className={styles.card}>
      <h2><RefreshCw size={17} aria-hidden="true" /> <Translated value="Externe tijden blokkeren in BARBR" /></h2>
      <p>Voeg de iCal-abonnementslink van Google Agenda, Apple Agenda of Outlook toe. BARBR neemt alleen de bezette tijd over. Een afspraak die al in BARBR staat, blijft staan.</p>
      {external && <div className={styles.stack}>
        <p><strong>{external.host}</strong>{external.syncedAt ? ' · ' + formatter.format(new Date(external.syncedAt)) : ''}</p>
        {external.failedAt && <p role="status">Het bijwerken is mislukt. De laatst geladen tijden blijven gelden.</p>}
        <div className={styles.actions}>
          <button type="button" className="button" disabled={busy || !employee.active} onClick={() => void act('refresh')}>Nu vernieuwen</button>
          <button type="button" className="button" disabled={busy} onClick={() => void act('disconnect')}>Koppeling verwijderen</button>
        </div>
        <p>Koppel alleen een bronagenda met je overige afspraken. Gebruik hiervoor geen agenda waarin je de BARBR-planning hebt geïmporteerd.</p>
      </div>}
      <form className={styles.stack} onSubmit={(event: FormEvent) => { event.preventDefault(); void act('connect') }}>
        <label className={styles.field}>{external ? 'Andere iCal-link' : 'iCal-link'}<input type="url" required maxLength={2048} value={url}
          disabled={busy || !employee.active} autoComplete="off" spellCheck={false} onChange={event => setUrl(event.target.value)} />
        </label>
        <div className={styles.actions}><button type="submit" className="button button-primary" disabled={busy || !employee.active}>
          {external ? 'Koppeling vervangen' : 'Agenda koppelen'}</button></div>
      </form>
    </section>
    {notice && <p role="status">{notice}</p>}
    {problem && <p role="alert" className={styles.problem}>{problem}</p>}
  </div>
}
