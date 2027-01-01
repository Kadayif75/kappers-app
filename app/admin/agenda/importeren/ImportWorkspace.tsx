'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { CalendarCheck, FileUp } from 'lucide-react'
import { apiFetch } from '@/services/http'
import { downloadCsv } from '@/lib/downloadCsv'
import { importColumns, type CalendarImportField, type CalendarImportMapping, type ImportPreviewRow } from '@/lib/calendar/importFields'
import styles from './calendarImport.module.css'

type Employee = { id: string; name: string; is_active: boolean }
type Inspection = {
  format: 'table' | 'ics'; columns: string[]; mapping: CalendarImportMapping; distinct: string[][];
  samples: string[][]; total: number; omitted: number
}
const labels: Record<ImportPreviewRow['result'], string> = {
  ready: 'Klaar', imported: 'Geïmporteerd', duplicate: 'Dubbel', conflict: 'Tijdconflict',
  mapping: 'Koppeling ontbreekt', invalid: 'Controleren', outside: 'Overgeslagen',
}
const pageSize = 25

export default function ImportWorkspace({ salonId, employees, services }: { salonId: string; employees: Employee[]; services: { id: string; name: string }[] }) {
  const [file, setFile] = useState<File>()
  const [zone, setZone] = useState('Europe/Amsterdam')
  const [source, setSource] = useState('')
  const [history, setHistory] = useState(false)
  const [reminders, setReminders] = useState(false)
  const [inspection, setInspection] = useState<Inspection>()
  const [columns, setColumns] = useState<CalendarImportMapping>({})
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [serviceMapping, setServiceMapping] = useState<Record<string, string>>({})
  const [fallbackEmployee, setFallbackEmployee] = useState('')
  const [location, setLocation] = useState('')
  const [duration, setDuration] = useState(30)
  const [rows, setRows] = useState<ImportPreviewRow[]>()
  const [page, setPage] = useState(0)
  const [committed, setCommitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sourceNames = inspection?.distinct[columns.employee ?? -1] ?? []
  const sourceServices = inspection?.distinct[columns.service ?? -1] ?? []
  const sourceLocations = inspection?.distinct[columns.location ?? -1] ?? []
  const summary = rows?.reduce<Partial<Record<ImportPreviewRow['result'], number>>>((totals, row) => {
    totals[row.result] = (totals[row.result] ?? 0) + 1
    return totals
  }, {})
  const display = rows?.slice(page * pageSize, (page + 1) * pageSize)
  const date = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Amsterdam' })

  function invalidatePreview() {
    setRows(undefined)
    setCommitted(false)
    setPage(0)
    setError('')
  }

  function changeColumn(key: CalendarImportField, raw: string) {
    setColumns(current => ({ ...current, [key]: raw === '' ? undefined : Number(raw) }))
    if (key === 'employee') setMapping({})
    if (key === 'service') setServiceMapping({})
    if (key === 'location') setLocation('')
    invalidatePreview()
  }

  async function submit(mode: 'inspect' | 'preview' | 'commit') {
    if (!file || busy || (mode === 'commit' && (!summary?.ready || committed))) return
    setBusy(true)
    setError('')
    const data = new FormData()
    data.set('file', file)
    data.set('zone', zone)
    data.set('history', String(history))
    data.set('options', JSON.stringify({
      columns, employees: mapping, services: serviceMapping, fallbackEmployee, source: source.trim() || 'bestand', location, duration, history, reminders,
    }))
    try {
      const response = await apiFetch(`/api/calendar/import?${new URLSearchParams({ mode, salon: salonId })}`, { method: 'POST', body: data })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'De import is mislukt.')
      if (mode === 'inspect') {
        setInspection(payload)
        setColumns(payload.mapping)
        setMapping({})
        setServiceMapping({})
        setLocation('')
        invalidatePreview()
      } else {
        setRows(payload.rows)
        setPage(0)
        setCommitted(mode === 'commit')
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'De import is mislukt.')
    } finally { setBusy(false) }
  }

  function downloadTemplate() {
    downloadCsv('barbr-afspraken-voorbeeld.csv', [
      ['Naam klant', 'E-mailadres', 'Datum', 'Tijd', 'Duur', 'Medewerker', 'Behandeling', 'Vestiging', 'Prijs', 'Afspraak-ID uit bron', 'Opmerkingen'],
      ['Jamie Voorbeeld', '', '2027-05-01', '14:00', '30', 'Naam medewerker', 'Knippen', '', '25,00', 'voorbeeld-123', ''],
    ])
  }

  return <>
    <section className={'panel ' + styles.card}>
      <h2><FileUp size={18} aria-hidden="true" /> Bestand kiezen</h2>
      <form className={styles.stack} onSubmit={(event: FormEvent) => { event.preventDefault(); void submit('inspect') }}>
        <fieldset className={styles.stack} disabled={busy}>
          <div className={styles.fields}>
            <label>Bestand<input type="file" accept=".csv,.xlsx,.ics,.ical" required onChange={event => {
              setFile(event.target.files?.[0]); setInspection(undefined); invalidatePreview()
            }} /></label>
            <label>Tijdzone van het bronbestand<input list="import-timezone" value={zone} required maxLength={64} onChange={event => {
              setZone(event.target.value); setInspection(undefined); invalidatePreview()
            }} />
              <datalist id="import-timezone"><option value="Europe/Amsterdam" /><option value="Europe/Brussels" />
                <option value="Europe/London" /><option value="Europe/Berlin" /><option value="America/New_York" /><option value="UTC" /></datalist>
            </label>
          </div>
          <label className={styles.toggle}><input type="checkbox" checked={history} onChange={event => {
            setHistory(event.target.checked); setInspection(undefined); invalidatePreview()
          }} /> Ook afspraken van het afgelopen jaar meenemen</label>
          <p>CSV, het eerste tabblad van Excel (.xlsx) of iCal (.ics), maximaal 2 MB en 1.000 afspraken per bestand.</p>
          <div className={styles.actions}>
            <button type="submit" className="button button-primary" disabled={!file}>{busy && !inspection ? 'Bezig…' : 'Bestand uitlezen'}</button>
            <button type="button" className="button" onClick={downloadTemplate}>Voorbeeldbestand downloaden</button>
          </div>
        </fieldset>
      </form>
    </section>

    {inspection && <section className={'panel ' + styles.card}>
      <h2>Gegevens koppelen</h2>
      <p>{inspection.total} regels gevonden. Tijden in het voorbeeld hieronder worden getoond in Nederlandse tijd.</p>
      {inspection.omitted > 0 && <p>{inspection.omitted} gebeurtenissen zonder bruikbare afspraakduur of voor een hele dag zijn overgeslagen.</p>}
      <form className={styles.stack} onSubmit={(event: FormEvent) => { event.preventDefault(); void submit('preview') }}>
        <fieldset className={styles.stack} disabled={busy}>
          {inspection.format === 'table' && <div className={styles.fields}>{Object.entries(importColumns).map(([field, names]) => {
            const key = field as CalendarImportField
            const required = key === 'customer' || key === 'start'
            return <label key={key}>{names[0]}<select value={columns[key] ?? ''} required={required} onChange={event => changeColumn(key, event.target.value)}>
              <option value="">{required ? 'Kies een kolom' : 'Geen kolom'}</option>
              {inspection.columns.map((name, index) => <option value={index} key={index}>{name || 'Kolom ' + (index + 1)}</option>)}
            </select></label>
          })}</div>}
          {inspection.samples.length > 0 && <details>
            <summary>Voorbeeld van het bronbestand</summary>
            <div className={styles.table}><table><thead><tr>{inspection.columns.map((name, i) => <th key={i} scope="col">{name}</th>)}</tr></thead>
              <tbody>{inspection.samples.map((row, i) => <tr key={i}>{inspection.columns.map((_, j) => <td key={j}>{row[j]}</td>)}</tr>)}</tbody></table></div>
          </details>}
          <div className={styles.fields}>
            <label>Medewerker als het bestand geen naam bevat<select value={fallbackEmployee} onChange={event => { setFallbackEmployee(event.target.value); invalidatePreview() }}>
              <option value="">Automatisch als er één medewerker is</option>
              {employees.map(person => <option key={person.id} value={person.id}>{person.name}{person.is_active ? '' : ' (inactief)'}</option>)}
            </select></label>
            <label>Standaardduur zonder eindtijd of behandeling (minuten)<input type="number" min={1} max={1440} required value={duration || ''}
              onChange={event => { setDuration(Number(event.target.value)); invalidatePreview() }} /></label>
            <label>Naam van het bronsysteem<input value={source} maxLength={80} onChange={event => { setSource(event.target.value); invalidatePreview() }} /></label>
            {sourceLocations.length > 0 && <label>Vestiging uit het bestand<select value={location} required={sourceLocations.length > 1}
              onChange={event => { setLocation(event.target.value); invalidatePreview() }}>
              <option value="">{sourceLocations.length > 1 ? 'Kies één vestiging' : 'Alle regels'}</option>
              {sourceLocations.map(name => <option key={name}>{name}</option>)}
            </select></label>}
          </div>
          {sourceLocations.length > 1 && <p>Importeer per vestiging. Kies bovenaan in BARBR steeds de vestiging waar de afspraken terecht moeten komen.</p>}
          {sourceNames.length > 0 && <fieldset className={styles.stack}>
            <legend>Medewerkers uit het bestand</legend>
            <div className={styles.fields}>{sourceNames.map(name => <label key={name}>{name}<select value={mapping[name] ?? ''}
              onChange={event => {
                const value = event.target.value
                setMapping(current => {
                  const next = { ...current }
                  if (value) next[name] = value
                  else delete next[name]
                  return next
                })
                invalidatePreview()
              }}>
              <option value="">Zoek dezelfde naam in BARBR</option>
              {employees.map(person => <option key={person.id} value={person.id}>{person.name}{person.is_active ? '' : ' (inactief)'}</option>)}
            </select></label>)}</div>
          </fieldset>}
          {sourceServices.length > 0 && services.length > 0 && <fieldset className={styles.stack}>
            <legend>Behandelingen uit het bestand</legend>
            <div className={styles.fields}>{sourceServices.map(name => <label key={name}>{name}<select value={serviceMapping[name] ?? ''}
              onChange={event => {
                const value = event.target.value
                setServiceMapping(current => {
                  const next = { ...current }
                  if (value) next[name] = value
                  else delete next[name]
                  return next
                })
                invalidatePreview()
              }}>
              <option value="">Dezelfde naam koppelen of originele naam bewaren</option>
              {services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}
            </select></label>)}</div>
          </fieldset>}
          <label className={styles.toggle}><input type="checkbox" checked={reminders} onChange={event => { setReminders(event.target.checked); invalidatePreview() }} />
            Geplande afspraakherinneringen toestaan voor toekomstige geïmporteerde afspraken</label>
          <div className={styles.actions}><button type="submit" className="button button-primary">Import controleren</button></div>
        </fieldset>
      </form>
    </section>}

    {error && <p className={styles.error} role="alert">{error}</p>}
    {rows && <section className={'panel ' + styles.card}>
      <h2><CalendarCheck size={18} aria-hidden="true" /> {committed ? 'Importresultaat' : 'Controle vóór import'}</h2>
      <p role="status">{rows.length ? Object.entries(summary ?? {}).map(([status, count]) => count + ' ' + labels[status as keyof typeof labels].toLowerCase()).join(' · ') : 'Geen afspraken in deze selectie.'}</p>
      <div className={styles.table}><table>
        <thead><tr><th scope="col">Regel</th><th scope="col">Klant</th><th scope="col">Start (Nederlandse tijd)</th><th scope="col">Medewerker</th><th scope="col">Uitkomst</th></tr></thead>
        <tbody>{display?.map(row => <tr key={row.row}><td>{row.row}</td><td>{row.customer}</td>
          <td>{row.when && Number.isFinite(Date.parse(row.when)) && row.result !== 'invalid' ? date.format(new Date(row.when)) : row.when}</td>
          <td>{row.employee}{row.service && <small>{row.service}</small>}</td>
          <td><strong>{labels[row.result]}</strong>{row.problem && <small>{row.problem}</small>}</td></tr>)}</tbody>
      </table></div>
      {rows.length > pageSize && <div className={styles.actions}>
        <button type="button" className="button" disabled={!page} onClick={() => setPage(current => current - 1)}>Vorige</button>
        <span>Pagina {page + 1} van {Math.ceil(rows.length / pageSize)}</span>
        <button type="button" className="button" disabled={(page + 1) * pageSize >= rows.length} onClick={() => setPage(current => current + 1)}>Volgende</button>
      </div>}
      <div className={styles.actions}>
        {!committed && <button className="button button-primary" disabled={busy || !summary?.ready} onClick={() => void submit('commit')}>
          {busy ? 'Importeren…' : (summary?.ready ?? 0) + ' afspraken importeren'}
        </button>}
        {committed && <Link href="/admin/agenda" className="button button-primary">Naar agenda</Link>}
      </div>
    </section>}
  </>
}
