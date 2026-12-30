'use client'
import { Translated } from '@/components/LanguageProvider'

import { useRef, useState, type FormEvent } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { ArrowDownUp, ChevronDown, Download, LockOpen, Plus, ReceiptText, Wallet, X } from 'lucide-react'
import { downloadCsv } from '@/lib/downloadCsv'
import MonthCalendar from '../MonthCalendar'
import { loadCashLedger, saveCashDay } from '@/services/workspace'
import type { CashCommand, CashLedger as Ledger, CashTransaction as Transaction } from '@/services/contracts'
import { useAdminSalon } from '../AdminSalonProvider'
import shell from '../barbr.module.css'
import styles from './cashbook.module.css'

const columns = [
  { key: 'time', label: 'Tijd', sortable: true },
  { key: 'type', label: 'Type', sortable: true },
  { key: 'description', label: 'Omschrijving', sortable: true },
  { key: 'amount', label: 'Bedrag' },
  { key: 'vat', label: 'BTW' },
  { key: 'author', label: 'Geregistreerd door' },
] as const

type Column = typeof columns[number]['key']
type SortColumn = 'time' | 'type' | 'description'
type Action = 'Startsaldo' | 'Transactie' | 'Dag afsluiten'

const euros = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
const formatCash = (cents: number) => euros.format(cents / 100)
const signedAmount = (row: Transaction) => row.type === 'Uitgave' ? -row.amount : row.amount
const amountLabel = (row: Transaction) => formatCash(signedAmount(row))
const pageSize = 10

export default function Cashbook({ today, initialLedger }: { today: string; initialLedger: Ledger | null }) {
  const { salon, salonId } = useAdminSalon()
  const [selected, setSelected] = useState(today)
  const [query, setQuery] = useState('')
  const [hidden, setHidden] = useState<Column[]>([])
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<{ key: SortColumn; ascending: boolean }>({ key: 'time', ascending: false })
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)
  const exportMenu = useRef<HTMLDetailsElement>(null)
  const entryId = useRef('')
  const [action, setAction] = useState<Action | null>(null)
  const [formError, setFormError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const { data: ledger, error: ledgerError, mutate } = useSWR<Ledger>(
    ['cashbook', salonId, selected],
    () => loadCashLedger(salonId, selected),
    { fallbackData: selected === today ? initialLedger ?? undefined : undefined },
  )

  const ready = ledger?.day === selected
  const closed = ledger?.closed === true
  const date = selected.split('-').reverse().join('-')
  const dailyRows = ready ? ledger.transactions : []
  const incoming = dailyRows.filter(row => row.type === 'Ontvangst').reduce((total, row) => total + row.amount, 0)
  const outgoing = dailyRows.filter(row => row.type === 'Uitgave').reduce((total, row) => total + row.amount, 0)
  const balance = ledger?.balance ?? 0

  const metrics = [
    { title: 'Kassaldo', value: balance, hint: 'Saldo t/m deze dag' },
    { title: 'Contant ontvangen', value: incoming, hint: 'Ontvangsten deze dag' },
    { title: 'Contant uitgegeven', value: outgoing, hint: 'Uitgaven deze dag' },
    { title: 'Netto kasstroom', value: incoming - outgoing, hint: 'In − uit deze dag' },
  ]

  const search = query.trim().toLocaleLowerCase('nl-NL')
  const filtered = dailyRows
    .filter(row => [row.time, row.type, row.description, amountLabel(row), row.vat, row.author]
      .some(value => value.toLocaleLowerCase('nl-NL').includes(search)))
    .sort((a, b) => a[sort.key].localeCompare(b[sort.key], 'nl-NL') * (sort.ascending ? 1 : -1))
  const maxPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1)
  const currentPage = Math.min(page, maxPage)
  const rows = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
  const visible = columns.filter(column => !hidden.includes(column.key))

  function changeSort(key: SortColumn) {
    setSort(previous => ({ key, ascending: previous.key !== key || !previous.ascending }))
    setPage(0)
  }

  function openAction(nextAction: Action) {
    setFormError('')
    entryId.current = crypto.randomUUID()
    setAction(nextAction)
    dialog.current?.showModal()
  }

  async function saveAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || closed || saving || !action) return
    const form = new FormData(event.currentTarget)
    const amount = Math.round(Number(form.get('amount')) * 100)
    const description = String(form.get('description') ?? '').trim()
    if (action === 'Transactie' && !description) return setFormError('Vul een omschrijving in.')
    if (!Number.isSafeInteger(amount) || amount > (action === 'Transactie' ? 10_000_000 : 100_000_000)
        || amount < (action === 'Transactie' ? 1 : 0)) return setFormError('Vul een geldig bedrag in.')

    setSaving(true)
    const command: CashCommand = action === 'Transactie'
      ? { kind: 'entry', day: selected, id: entryId.current,
          direction: form.get('type') === 'Uitgave' ? 'expense' : 'income',
          amount, vat: Number(form.get('vat')), description }
      : action === 'Startsaldo' ? { kind: 'opening', day: selected, amount } : { kind: 'close', day: selected }
    const { ok } = await saveCashDay(salonId, command)
    if (!ok) {
      setSaving(false)
      setFormError('Opslaan mislukt. Controleer of de kasdag nog open is.')
      void mutate()
      return
    }
    if (action === 'Dag afsluiten') {
      await mutate(current => ({ ...(current ?? ledger), closed: true }))
    } else {
      await mutate()
    }
    setSaving(false)
    setQuery('')
    setPage(0)
    dialog.current?.close()
  }

  function exportCsv() {
    if (!ready) return
    if (exportMenu.current) exportMenu.current.open = false
    setExportError(false)
    downloadCsv(`kasboek-${selected}.csv`, [
      columns.map(column => column.label),
      ...dailyRows.map(row => columns.map(column => column.key === 'amount' ? amountLabel(row) : row[column.key])),
    ])
  }

  async function exportExcel() {
    if (!ready || exporting) return
    if (exportMenu.current) exportMenu.current.open = false
    setExportError(false)
    setExporting(true)
    try {
      const { createCashLedgerWorkbook } = await import('@/lib/cashLedgerExport')
      const file = await createCashLedgerWorkbook(ledger, salon.name)
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = `kasboek-${ledger.day}.xlsx`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setExportError(true)
    } finally {
      setExporting(false)
    }
  }

  return (
    <main className={styles.cashbook}>
      <aside className={styles.rail} aria-label="Datum kiezen">
        <MonthCalendar selected={selected} latestDay={today} onSelect={day => {
          setSelected(day)
          setPage(0)
        }} />
      </aside>
      <div className={styles.board}>
        <header className={styles.toolbar}>
          <h1><Translated value={"Kasboek"} /></h1>
          <div className={styles.actions}>
            <Link href="/admin/agenda" className={`${styles.button} ${styles.appointments}`}>
              <ReceiptText size={14} /> <Translated value={"Afspraken"} />
            </Link>
            <details className={styles.exportMenu} ref={exportMenu} onKeyDown={event => {
              if (event.key === 'Escape' && event.currentTarget.open) {
                event.currentTarget.open = false
                event.currentTarget.querySelector('summary')?.focus()
              }
            }}>
              <summary className={styles.button} aria-disabled={!ready || exporting} onClick={event => {
                if (!ready || exporting) event.preventDefault()
              }}>
                <Download size={14} aria-hidden="true" /> <Translated value={exporting ? 'Excel voorbereiden…' : 'Exporteren'} />
              </summary>
              <div className={styles.menu}>
                <button type="button" onClick={() => void exportExcel()} disabled={!ready || exporting}>Excel (.xlsx)</button>
                <button type="button" onClick={exportCsv} disabled={!ready}>CSV (.csv)</button>
              </div>
            </details>
            <button type="button" className={styles.button} disabled={!ready || closed} onClick={() => openAction('Startsaldo')}><Wallet size={14} /> <Translated value={"Startsaldo"} /></button>
            <button type="button" className={styles.button} disabled={!ready || closed} onClick={() => openAction('Transactie')}><Plus size={14} /> <Translated value={"Transactie"} /></button>
            <button type="button" className={styles.button} disabled={!ready || closed} onClick={() => openAction('Dag afsluiten')}><LockOpen size={14} /> {closed ? 'Dag afgesloten' : 'Dag afsluiten'}</button>
          </div>
        </header>
        <div className={styles.body}>
          {exportError && <p className={styles.exportError} role="alert"><Translated value="Het Excel-bestand kon niet worden gemaakt. Probeer het opnieuw." /></p>}
          <dl className={`${shell.metrics} ${styles.metrics}`} aria-label="Kasoverzicht">
            {metrics.map(({ title, value, hint }) => (
              <div className={shell.metric} key={title}>
                <dt>{title}</dt>
                <dd><span className={shell.metricValue}>{ready ? formatCash(value) : '—'}</span></dd>
                <small>{hint}</small>
              </div>
            ))}
          </dl>
          <section aria-labelledby="cashbook-transactions" className={styles.transactions}>
            <h2 id="cashbook-transactions"><Translated value={"Transacties"} /></h2>
            <p className={styles.subheading}><Translated value={"Transacties op"} /> <time dateTime={selected}>{date}</time></p>
            <div className={styles.filters}>
              <input aria-label="Transacties zoeken" placeholder="Zoeken..." type="search" value={query} onChange={event => {
                setQuery(event.target.value)
                setPage(0)
              }} />
              <details className={styles.columnMenu}>
                <summary className={styles.button}><Translated value={"Kolommen"} /> <ChevronDown size={16} /></summary>
                <div className={styles.menu}>
                  {columns.map(column => (
                    <label key={column.key}><input type="checkbox" checked={!hidden.includes(column.key)}
                      disabled={visible.length === 1 && visible[0].key === column.key}
                      onChange={() => setHidden(current => current.includes(column.key)
                        ? current.filter(key => key !== column.key) : [...current, column.key])} />{column.label}</label>
                  ))}
                </div>
              </details>
            </div>
            <div className={styles.tableScroll} role="region" aria-label="Transactietabel" tabIndex={0}>
              <table className={styles.table}>
                <colgroup>{visible.map(column => <col key={column.key} className={styles[column.key]} />)}</colgroup>
                <thead>
                  <tr>{visible.map(column => (
                    <th scope="col" key={column.key} data-numeric={column.key === 'amount'}
                      aria-sort={sort.key === column.key ? (sort.ascending ? 'ascending' : 'descending') : undefined}>
                      {'sortable' in column ? (
                        <button type="button" onClick={() => changeSort(column.key)}>{column.label} <ArrowDownUp size={14} /></button>
                      ) : column.label}
                    </th>
                  ))}</tr>
                </thead>
                <tbody>
                  {rows.length ? rows.map(row => (
                    <tr key={row.id}>{visible.map(column => (
                      <td data-numeric={column.key === 'amount'} key={column.key}>
                        {column.key === 'amount' ? amountLabel(row) : row[column.key]}
                      </td>
                    ))}</tr>
                  )) : (
                    <tr><td className={styles.empty} colSpan={visible.length}>
                      {ready ? 'Geen transacties gevonden in deze periode.' : ledgerError ? (
                        <button type="button" className={styles.button} onClick={() => { void mutate() }}><Translated value={"Laden mislukt. Opnieuw proberen"} /></button>
                      ) : 'Kasboek laden…'}
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <footer className={styles.tableFooter}>
              <span aria-live="polite">{ready ? `${filtered.length} transactie(s).` : '—'}</span>
              <div>
                <button type="button" className={styles.button} disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><Translated value={"Vorige"} /></button>
                <button type="button" className={styles.button} disabled={currentPage === maxPage} onClick={() => setPage(currentPage + 1)}><Translated value={"Volgende"} /></button>
              </div>
            </footer>
          </section>
        </div>
      </div>
      <dialog ref={dialog} onCancel={event => { if (saving) event.preventDefault() }} className={styles.dialog} onClose={() => setAction(null)} aria-labelledby="cashbook-action">
          {action ? (
            <form onSubmit={saveAction}>
              <header>
                <h2 id="cashbook-action">{action}</h2>
                <button type="button" className={styles.button} aria-label="Sluiten" disabled={saving} onClick={() => dialog.current?.close()}><X size={16} /></button>
              </header>
              {action === 'Dag afsluiten' ? <p><Translated value={"Kasdag"} /> {date} <Translated value={"definitief afsluiten?"} /></p> : (
                <>
                  {action === 'Transactie' ? (
                    <>
                      <label><Translated value={"Type"} /><select name="type"><option value="Ontvangst"><Translated value={"Ontvangst"} /></option><option value="Uitgave"><Translated value={"Uitgave"} /></option></select></label>
                      <label><Translated value={"Omschrijving"} /><input name="description" required maxLength={150} /></label>
                    </>
                  ) : null}
                  <label><Translated value={"Bedrag in euro"} />
                    <input name="amount" type="number" step="0.01" min={action === 'Transactie' ? '0.01' : '0'}
                      max={action === 'Transactie' ? 100000 : 1000000} required defaultValue={action === 'Startsaldo' && ledger?.opening != null ? ledger.opening / 100 : undefined} />
                  </label>
                  {action === 'Transactie' ? (
                    <label>BTW<select name="vat"><option>0</option><option>9</option><option>21</option></select></label>
                  ) : null}
                </>
              )}
              {formError ? <p role="alert">{formError}</p> : null}
              <button type="submit" disabled={saving} className={`${styles.button} ${styles.submit}`}>{action === 'Dag afsluiten' ? action : 'Opslaan'}</button>
            </form>
          ) : null}
      </dialog>
    </main>
  )
}
