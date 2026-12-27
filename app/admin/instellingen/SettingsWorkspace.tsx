'use client'
import { Translated, useLanguage } from '@/components/LanguageProvider'

import Link from 'next/link'
import LoadingStatus from '@/components/LoadingStatus'
import { useSearchParams } from 'next/navigation'
import { CalendarCheck, ChevronDown, Info, Play, Plus, Trash2, Volume2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createClient } from '@/lib/supabase/client'
import { playNotificationSound, type SoundPreference } from '@/lib/notificationSound'
import type { Closure, EmailPreference, OpeningDay, SalonRules } from '@/lib/salonSettings'
import { useAdminSalon } from '../AdminSalonProvider'
import { sections, settingsSection, type Section } from './sections'
import styles from './settings.module.css'

type Preferences = {
  address: string
  intro: string
  booking_enabled: boolean
  cancellation_hours: number
  rules: SalonRules
  opening_hours: OpeningDay[]
  closures: Closure[]
  email: EmailPreference
  sound: SoundPreference
} & ReminderPreferences

type ReminderPreferences = {
  appointment_reminders: boolean
  appointment_reminder_minutes_before: number
  appointment_reminder_time: string | null
  appointment_reminder_days_before: number
}

type Settings = Preferences & { google_connected: boolean; updated_at?: string }

const days = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag']
const deadlines = [0, 120, 720, 1440, 2880]
const companyRules = [
  { key: 'evening', label: 'Avondtarief start om', hint: 'Tijdstip waarop het avondtarief ingaat.', options: [] },
  { key: 'lead', label: 'Minimale boekingstijd vooraf', hint: 'Minimale tijd tussen boeken en de afspraak.', options: [0, 30, 60, 120, 1440, 2880] },
  { key: 'cancel', label: 'Annuleer termijn', hint: 'Hoe lang vooraf een klant kan annuleren.', options: deadlines },
  { key: 'move', label: 'Verplaatsen tot', hint: 'Hoe lang vooraf een klant kan verplaatsen.', options: deadlines },
  { key: 'fee', label: 'No-show tarief', hint: 'Percentage van de prijs bij afwezigheid.', options: [0, 25, 50, 75, 100] },
] as const

function ruleLabel(key: keyof SalonRules, value: number) {
  if (key === 'fee') return value ? `${value}%` : 'Geen (0%)'
  if (!value) return 'Geen'
  return value < 60 ? `${value} minuten` : `${value / 60} uur`
}

const notifications = [
  { key: 'new', name: 'Nieuwe afspraak', description: 'Ontvang een e-mail wanneer een klant een afspraak bij jou boekt.' },
  { key: 'cancel', name: 'Geannuleerde afspraak', description: 'Ontvang een e-mail wanneer een klant zijn afspraak bij jou annuleert.' },
  { key: 'moved', name: 'Verzette afspraak', description: 'Ontvang een e-mail wanneer een klant zijn afspraak bij jou verzet.' },
] as const

export default function SettingsWorkspace({ initialSettings, mailMode }: {
  initialSettings: Settings | null; mailMode?: 'mailpit' | 'resend'
}) {
  const { translate } = useLanguage()
  const { salonId } = useAdminSalon()
  const section = settingsSection(useSearchParams().get('tab'))
  return (
    <main className={styles.workspace}>
      <aside className={styles.rail}>
        <h2><Translated value={"Instellingen"} /></h2>
        <nav aria-label={translate('Instellingen')}>
          {(Object.entries(sections) as [Section, string][]).map(([id, title]) => {
            const href = id === 'bedrijfsregels' ? '/admin/instellingen' : `/admin/instellingen?tab=${id}`
            return <Link key={id} href={href} prefetch={false} aria-current={section === id ? 'page' : undefined}
              onNavigate={event => {
                event.preventDefault()
                if (section !== id) window.history.pushState(null, '', href)
              }}>{translate(title)}</Link>
          })}
        </nav>
      </aside>
      <div className={styles.board}>
        <h1>{translate(sections[section])}</h1>
        <div className={styles.body}>
          {section === 'email' && mailMode !== 'resend' && (
            <p className={styles.muted} role="status">
              {mailMode === 'mailpit'
                ? <><Translated value={"Testmails komen alleen binnen in"} /> <a href="http://127.0.0.1:54324" target="_blank" rel="noreferrer"><Translated value={"Mailpit"} /></a>.</>
                : translate('E-mailverzending is nog niet ingesteld. Je kunt je voorkeuren alvast opslaan.')}
            </p>
          )}
          {section === 'schermen' ? <Screens key={salonId} salonId={salonId} />
            : section === 'gevarenzone' ? <DangerZone key={salonId} /> : null}
          <SettingsForm section={section} salonId={salonId} initialSettings={initialSettings} />
        </div>
      </div>
    </main>
  )
}

function SettingsForm({ section, salonId, initialSettings }: {
  section: Section; salonId: string; initialSettings: Settings | null
}) {
  const [settings, setSettings] = useState(initialSettings)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<{ section: Section; message: string }>()
  const message = status?.section === section ? status.message : undefined

  async function save(changes: Partial<Preferences>) {
    if (!settings || saving) return false
    setSaving(true)
    setStatus(undefined)
    try {
      const table = createClient().from('kapper_salon_settings')
      let mutation
      if (settings.updated_at === undefined) {
        mutation = table.insert({ salon_id: salonId, ...changes })
      } else {
        const update = table.update(changes).eq('salon_id', salonId)
        mutation = update.eq('updated_at', settings.updated_at)
      }
      const { data, error } = await mutation.select('updated_at').maybeSingle()
      if (error && error.code !== '23505') throw error
      if (!data) {
        setStatus({ section, message: 'De instellingen zijn intussen gewijzigd. Vernieuw de pagina en probeer opnieuw.' })
        return false
      }
      setSettings({ ...settings, ...changes, updated_at: data.updated_at })
      setStatus({ section, message: 'Opgeslagen.' })
      return true
    } catch {
      setStatus({ section, message: 'Opslaan mislukt. Probeer het opnieuw.' })
      return false
    } finally {
      setSaving(false)
    }
  }

  if (section === 'schermen' || section === 'gevarenzone') return null
  if (!settings) return <p className={styles.error} role="alert"><Translated value={"Instellingen ophalen mislukt. Vernieuw de pagina om opnieuw te proberen."} /></p>
  const { rules, opening_hours, closures, email, sound, google_connected } = settings

  let content: ReactNode
  switch (section) {
    case 'bedrijfsregels':
      content = (
        <form onSubmit={event => {
          event.preventDefault()
          const fields = new FormData(event.currentTarget)
          const cancel = Number(fields.get('cancel'))
          void save({
            address: String(fields.get('address') ?? '').trim(),
            intro: String(fields.get('intro') ?? '').trim(),
            booking_enabled: fields.has('booking_enabled'),
            cancellation_hours: Math.ceil(cancel / 60),
            rules: {
              evening: String(fields.get('evening') ?? ''),
              lead: Number(fields.get('lead')),
              cancel,
              move: Number(fields.get('move')),
              fee: Number(fields.get('fee')),
            },
          })
        }}>
          <fieldset disabled={saving}>
            <label className={`${styles.rule} ${styles.field}`}><Translated value={"Adres"} />
              <input name="address" className={styles.input} defaultValue={settings.address} />
            </label>
            <label className={`${styles.rule} ${styles.field}`}><Translated value={"Introductie op de boekingspagina"} />
              <textarea name="intro" className={styles.input} defaultValue={settings.intro} />
            </label>
            <div className={styles.rule}>
              <Toggle name="booking_enabled" defaultChecked={settings.booking_enabled}><Translated value={"Online boeken toestaan"} /></Toggle>
            </div>
            {companyRules.map(rule => (
              <label className={`${styles.rule} ${styles.field}`} key={rule.key}>
                <span className={styles.info}><Translated value={rule.label} /><span title={rule.hint}><Info size={15} aria-hidden="true" /></span></span>
                {rule.key === 'evening'
                  ? <input name={rule.key} type="time" className={`${styles.input} ${styles.narrow}`} defaultValue={rules.evening} />
                  : <Select name={rule.key} options={[...new Set([...rule.options, rules[rule.key]])]
                      .sort((a, b) => a - b).map(value => ({ value: String(value), label: ruleLabel(rule.key, value) }))}
                      value={String(rules[rule.key])} width={styles.narrow} />}
              </label>
            ))}
          </fieldset>
          <SaveButton disabled={saving} status={message} />
        </form>
      )
      break
    case 'openingstijden':
      content = <OpeningHours hours={opening_hours} onSave={value => save({ opening_hours: value })} disabled={saving} status={message} />
      break
    case 'sluiten':
      content = <Closures items={closures} disabled={saving} status={message}
        onAdd={closure => save({ closures: [...closures, closure].sort((a, b) => a.start.localeCompare(b.start)) })}
        onRemove={id => save({ closures: closures.filter(closure => closure.id !== id) })} />
      break
    case 'google-agenda':
      content = (
        <p className={styles.muted}>
          <CalendarCheck size={16} className="inline" /> {google_connected ? 'Google Agenda is gekoppeld.' : 'Google Agenda is nog niet gekoppeld.'}
        </p>
      )
      break
    case 'geluiden':
      content = <Sounds disabled={saving} status={message} preference={sound} onUpdate={value => save({ sound: value })} />
      break
    case 'email':
      content = (
        <>
          <p className={styles.muted}><Translated value={"Kies welke e-mails de beheerders van deze vestiging ontvangen."} /></p>
          <form onSubmit={event => {
            event.preventDefault()
            const values = new FormData(event.currentTarget)
            const enabled = values.has('appointment_reminders')
            const changes: Partial<Preferences> = {
              email: { new: values.has('new'), cancel: values.has('cancel'), moved: values.has('moved') },
              appointment_reminders: enabled,
            }
            if (enabled && values.get('reminder_mode') === 'fixed') {
              changes.appointment_reminder_time = String(values.get('reminder_time'))
              changes.appointment_reminder_days_before = Number(values.get('reminder_days'))
            } else if (enabled) {
              changes.appointment_reminder_time = null
              changes.appointment_reminder_minutes_before = Number(values.get('reminder_hours')) * 60
            }
            void save(changes)
          }}>
            <fieldset disabled={saving} className={styles.notificationOptions}>
              {notifications.map(item => (
                <Toggle name={item.key} key={item.key} defaultChecked={email[item.key]}>
                  <Translated value={item.name} /><small><Translated value={item.description} /></small>
                </Toggle>
              ))}
            </fieldset>
            <ReminderOptions settings={settings} disabled={saving} />
            <SaveButton disabled={saving} compact status={message} />
          </form>
        </>
      )
      break
  }
  return <div key={section} onChange={() => setStatus(undefined)}>{content}</div>
}

function ReminderOptions({ settings, disabled }: { settings: ReminderPreferences; disabled: boolean }) {
  const [enabled, setEnabled] = useState(settings.appointment_reminders)
  const [fixed, setFixed] = useState(settings.appointment_reminder_time !== null)

  return (
    <fieldset disabled={disabled} className={styles.reminderOptions}>
      <Toggle name="appointment_reminders" checked={enabled} onChange={setEnabled}>
        <Translated value={"Afspraakherinnering voor klanten"} />
        <small><Translated value={"Stuur een e-mail voor bevestigde afspraken bij deze vestiging."} /></small>
      </Toggle>
      <div hidden={!enabled}>
        <div className={styles.reminderFields}>
          <label className={styles.field}>
            <Translated value={"Verzendmoment"} />
            <span className={styles.selectWrap}>
              <select name="reminder_mode" className={styles.select} value={fixed ? 'fixed' : 'relative'}
                disabled={!enabled} onChange={event => setFixed(event.target.value === 'fixed')}>
                <option value="relative"><Translated value={"Aantal uren vóór de afspraak"} /></option>
                <option value="fixed"><Translated value={"Op een vast tijdstip"} /></option>
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </span>
          </label>
          <div hidden={fixed}>
            <label className={styles.field}>
              <Translated value={"Uren vóór de afspraak"} />
              <input name="reminder_hours" type="number" min={0.5} max={168} step={0.5} required
                disabled={!enabled || fixed} className={`${styles.input} ${styles.narrow}`}
                defaultValue={settings.appointment_reminder_minutes_before / 60} />
            </label>
          </div>
          <div hidden={!fixed}>
            <div className={styles.dateRow}>
              <label className={styles.field}>
                <Translated value={"Verzenddag"} />
                <span className={styles.selectWrap}>
                  <select name="reminder_days" className={styles.select} disabled={!enabled || !fixed}
                    defaultValue={settings.appointment_reminder_days_before}>
                    <option value={0}><Translated value={"Dezelfde dag"} /></option>
                    <option value={1}><Translated value={"1 dag eerder"} /></option>
                    {[2, 3, 4, 5, 6, 7].map(day => <option key={day} value={day}>{day} <Translated value={"dagen eerder"} /></option>)}
                  </select>
                  <ChevronDown size={14} aria-hidden="true" />
                </span>
              </label>
              <label className={styles.field}>
                <Translated value={"Tijdstip"} />
                <input name="reminder_time" type="time" required disabled={!enabled || !fixed}
                  className={styles.input} defaultValue={settings.appointment_reminder_time?.slice(0, 5) ?? '09:00'} />
              </label>
            </div>
          </div>
          {fixed && <p className={styles.hint}><Translated value={"Nederlandse tijd. Kies je de dag van de afspraak, dan moet het tijdstip vóór aanvang liggen."} /></p>}
        </div>
      </div>
    </fieldset>
  )
}

function Toggle({ name, defaultChecked, checked, onChange, children }: {
  name?: string; defaultChecked?: boolean; checked?: boolean; onChange?: (checked: boolean) => void; children: ReactNode
}) {
  return (
    <label className={styles.switch}>
      <input type="checkbox" role="switch" name={name} defaultChecked={defaultChecked} checked={checked}
        onChange={onChange ? event => onChange(event.target.checked) : undefined} />
      <span className={styles.track} aria-hidden="true" />
      <span>{children}</span>
    </label>
  )
}

function Select({ name, value, options, width }: {
  name: string; value: string; options: { value: string; label: string }[]; width?: string
}) {
  return (
    <span className={`${styles.selectWrap} ${width ?? ''}`}>
      <select className={styles.select} name={name} defaultValue={value}>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </span>
  )
}

function SaveButton({ disabled, status, label = 'Opslaan', compact = false }: { disabled?: boolean; status?: string; label?: string; compact?: boolean }) {
  return <div className={`${styles.footer} ${compact ? styles.compactFooter : ''}`}>
    <button className={styles.primary} type="submit" disabled={disabled}><Translated value={label} /></button>
    {status ? <span className={styles.status} role="status"><Translated value={status} /></span> : null}
  </div>
}

function OpeningHours({ hours, onSave, disabled, status }: {
  hours: OpeningDay[]; onSave: (hours: OpeningDay[]) => void; disabled: boolean; status?: string
}) {
  const [draft, setDraft] = useState(hours)
  const [error, setError] = useState('')

  function update(day: number, patch: Partial<OpeningDay>) {
    setDraft(current => current.map((item, index) => index === day ? { ...item, ...patch } : item))
    setError('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const hours = draft.map(day => ({
      ...day,
      slots: [...day.slots].sort((a, b) => a.start.localeCompare(b.start)),
    }))
    for (const [index, day] of hours.entries()) {
      if (!day.open) continue
      if (!day.slots.length || day.slots.length > 24 ||
        day.slots.some((slot, i) => !slot.start || !slot.end || slot.start >= slot.end || (i > 0 && day.slots[i - 1].end > slot.start))) {
        setError(`Controleer de tijden op ${days[index].toLowerCase()}. Tijdvakken moeten een eindtijd na de starttijd hebben en mogen elkaar niet overlappen.`)
        return
      }
    }
    if (!disabled) onSave(hours)
  }

  return (
    <>
      <p className={styles.muted}><Translated value={"Stel in wanneer klanten online kunnen boeken bij je barbershop."} /></p>
      <form onSubmit={submit}>
        <fieldset disabled={disabled}>
          {draft.map(({ open, slots }, day) => (
            <div className={styles.day} key={days[day]}>
              <Toggle checked={open} onChange={checked => update(day, { open: checked })}>{days[day]}</Toggle>
              {open ? (
                <div className={styles.times}>
                  {slots.map((slot, i) => (
                    <div className={styles.slot} key={i}>
                      {(['start', 'end'] as const).map(field => (
                        <div className="contents" key={field}>
                          {field === 'end' ? <span aria-hidden="true">–</span> : null}
                          <input className={styles.input} aria-label={`${days[day]} ${field === 'start' ? 'van' : 'tot'} ${i + 1}`}
                            inputMode="numeric" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" required placeholder="uu:mm"
                            value={slot[field]} onChange={event => update(day, { slots: slots.map((value, index) =>
                              index === i ? { ...value, [field]: event.target.value } : value) })} />
                        </div>
                      ))}
                      {i > 0 ? <button className={styles.icon} type="button" aria-label={`Verwijder tijdvak ${i + 1} op ${days[day]}`}
                        onClick={() => update(day, { slots: slots.filter((_, index) => index !== i) })}><X size={14} /></button> : null}
                    </div>
                  ))}
                  <button type="button" className={styles.addSlot} onClick={() => update(day, { slots: [...slots, { start: '', end: '' }] })}><Plus size={14} /><Translated value={"Tijdvak toevoegen"} /></button>
                </div>
              ) : <span className={styles.hint}><Translated value={"Gesloten"} /></span>}
            </div>
          ))}
        </fieldset>
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
        <SaveButton label="Openingstijden opslaan" disabled={disabled} status={error ? undefined : status} />
      </form>
    </>
  )
}

function Closures({ items, disabled, status, onAdd, onRemove }: {
  items: Closure[]; disabled: boolean; status?: string; onAdd: (closure: Closure) => Promise<boolean>; onRemove: (id: string) => void
}) {
  const [fullDay, setFullDay] = useState(true)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    const target = event.currentTarget
    const form = new FormData(target)
    const begin = String(form.get('start') || '')
    const finish = String(form.get('end') || '')
    if (!begin || !finish || begin > finish || (!fullDay && begin === finish)) {
      setError('Kies een einddatum na de begindatum.')
      return
    }
    setError('')
    const added = await onAdd({ id: crypto.randomUUID(), start: begin, end: finish, name: String(form.get('name') ?? '').trim(), message: String(form.get('message') ?? '').trim() })
    if (!added) return
    target.reset()
    setStart(''); setEnd(''); setFullDay(true); setError('')
  }

  return (
    <>
      <p className={styles.muted}><Translated value={"Blokkeer periodes waarin je zaak gesloten is (feestdagen, vakantie, onderhoud). Klanten kunnen dan geen afspraak boeken in die periode."} /></p>
      {items.length ? (
        <ul className={styles.closureList}>{items.map(item => (
          <li key={item.id}>
            <div><strong>{item.name || 'Geplande sluiting'}</strong>
              <p>{item.start.replace('T', ' ')} – {item.end.replace('T', ' ')}</p>
              {item.message ? <p className={styles.hint}>{item.message}</p> : null}
            </div>
            <button type="button" className={styles.icon} aria-label={`Verwijder ${item.name || 'sluiting'}`} disabled={disabled} onClick={() => onRemove(item.id)}><Trash2 size={16} /></button>
          </li>
        ))}</ul>
      ) : <p className={styles.empty}><Translated value={"Nog geen sluitingen ingepland."} /></p>}
      <form className={styles.closureForm} onSubmit={submit}>
        <fieldset disabled={disabled} className={styles.closureFields}>
          <Toggle checked={fullDay} onChange={checked => {
            setFullDay(checked); setStart(''); setEnd(''); setError('')
          }}><Translated value={"Hele dag(en)"} /></Toggle>
          <div className={styles.dateRow}>
            {[{ label: 'Van', name: 'start', value: start, update: setStart }, { label: 'Tot en met', name: 'end', value: end, update: setEnd }].map(field => (
              <label className={styles.field} key={field.label}>{field.label}
                <span className={styles.dateControl} data-empty={!field.value}>
                  <input name={field.name} type={fullDay ? 'date' : 'datetime-local'} className={styles.input} value={field.value} required
                    onChange={event => { field.update(event.target.value); setError('') }} />
                  {!field.value ? <span aria-hidden="true"><Translated value={"Kies een datum"} /></span> : null}
                </span>
              </label>
            ))}
          </div>
          <label className={styles.field}><Translated value={"Interne naam (optioneel)"} /><input className={styles.input} name="name" placeholder="Bijv. Zomervakantie" maxLength={100} /></label>
          <label className={styles.field}><Translated value={"Bericht voor klanten (optioneel)"} /><textarea className={styles.input} name="message"
            placeholder="Bijv. We zijn gesloten wegens vakantie en openen weer op 1 augustus." maxLength={1000} />
            <span className={styles.hint}><Translated value={"Klanten zien dit bericht op de boekingspagina tijdens de sluiting."} /></span>
          </label>
        </fieldset>
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
        <SaveButton label="Afwezigheid toevoegen" disabled={disabled} status={error ? undefined : status} />
      </form>
    </>
  )
}

function Sounds({ disabled, status, preference, onUpdate }: {
  disabled: boolean; status?: string; preference: SoundPreference; onUpdate: (value: SoundPreference) => void
}) {
  const [playError, setPlayError] = useState('')
  return (
    <>
      <p className={styles.muted}><Translated value={"Kies een notificatiegeluid voor nieuwe afspraken."} /></p>
      <form className={styles.soundForm} onSubmit={event => {
        event.preventDefault()
        setPlayError('')
        const values = new FormData(event.currentTarget)
        onUpdate({ sound: String(values.get('sound')), destination: values.get('destination') === 'off' ? 'off' : 'dashboard' })
      }}>
        <div className={styles.field}>
          <label htmlFor="settings-sound"><Translated value={"Geluid"} /></label>
          <div className={styles.soundRow}>
            <span className={`${styles.selectWrap} ${styles.soundWidth}`} data-icon="true">
              <Volume2 size={14} aria-hidden="true" />
              <select id="settings-sound" disabled={disabled} className={styles.select} name="sound" defaultValue={preference.sound}>
                {[1, 2, 3].map(sound => <option value={sound} key={sound}><Translated value={"Geluid"} /> {sound}</option>)}
              </select><ChevronDown size={14} aria-hidden="true" />
            </span>
            <button className={styles.secondary} type="button" disabled={disabled} onClick={event => {
              const value = new FormData(event.currentTarget.form!).get('sound')
              setPlayError('')
              void playNotificationSound(String(value)).catch(() => setPlayError('Het geluid kon niet worden afgespeeld.'))
            }}><Play size={14} /><Translated value={"Afspelen"} /></button>
          </div>
        </div>
        <fieldset disabled={disabled}><label className={styles.field}><Translated value={"Afspelen op"} />
          <Select name="destination" value={preference.destination} width={styles.soundWidth} options={[
            { value: 'dashboard', label: 'Dashboard' }, { value: 'off', label: 'Uit' },
          ]} />
          <span className={styles.muted}><Translated value={"Het geluid speelt af in het dashboard (de beheer-omgeving)."} /></span>
        </label></fieldset>
        <SaveButton compact status={playError || status} disabled={disabled} />
      </form>
    </>
  )
}

function Screens({ salonId }: { salonId: string }) {
  const [screens, setScreens] = useState<{ id: string; name: string }[]>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void createClient().from('screens')
      .select('id,name')
      .eq('salon_id', salonId)
      .order('created_at')
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (controller.signal.aborted) return
        if (error) setError(true)
        else setScreens(data)
      })
    return () => controller.abort()
  }, [salonId])

  if (error) return <p className={styles.error} role="alert"><Translated value={"Schermen ophalen mislukt. Vernieuw de pagina."} /></p>
  if (!screens) return <LoadingStatus className={styles.muted}><Translated value={"Schermen laden…"} /></LoadingStatus>
  return screens.length ? (
    <ul className={styles.closureList}>
      {screens.map(screen => <li key={screen.id}>{screen.name}</li>)}
    </ul>
  ) : <p className={styles.empty}><Translated value={"Nog geen schermen gekoppeld."} /></p>
}

function DangerZone() {
  const { salonId, salon } = useAdminSalon()
  const dialog = useRef<HTMLDialogElement>(null)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function removeSalon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (deleting || !salon.name) return
    const name = new FormData(event.currentTarget).get('name')
    if (name !== salon.name) {
      setError('De naam komt niet overeen.')
      return
    }
    setError('')
    setDeleting(true)
    try {
      const response = await fetch(`/api/salons?salon_id=${encodeURIComponent(salonId)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      if (!response.ok) {
        const result = await response.json()
        setError(result.error || 'Verwijderen mislukt.')
        setDeleting(false)
        return
      }
      window.location.replace('/admin/locaties')
    } catch {
      setError('Verwijderen mislukt. Controleer je verbinding en probeer het opnieuw.')
      setDeleting(false)
    }
  }

  return (
    <>
      <p className={styles.muted}><Translated value={"Verwijder je barbershop permanent uit je account. Boekingspagina en gegevens zijn daarna niet meer bereikbaar."} /></p>
      <button type="button" className={styles.danger} disabled={!salon.name || deleting}
        onClick={() => {
          dialog.current?.querySelector('form')?.reset()
          setError('')
          dialog.current?.showModal()
        }}>
        <Trash2 size={16} /><Translated value={"Verwijderen"} />
      </button>
      <dialog className={styles.dialog} ref={dialog} aria-labelledby="delete-title" onCancel={event => {
        if (deleting) event.preventDefault()
      }}>
        <form onSubmit={removeSalon}>
          <h2 id="delete-title"><Translated value={"Barbershop verwijderen"} /></h2>
          <p><Translated value={"Hiermee verwijder je de locatie en alle bijbehorende gegevens definitief."} /></p>
          <label className={styles.field}><Translated value={"Typ"} /> {salon.name} <Translated value={"ter bevestiging"} />
            <input className={styles.input} name="name" disabled={deleting} autoComplete="off" required />
          </label>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <div className={styles.dialogActions}>
            <button className={styles.secondary} disabled={deleting} type="button" onClick={() => dialog.current?.close()}><Translated value={"Annuleren"} /></button>
            <button className={styles.danger} disabled={deleting}>{deleting ? 'Verwijderen…' : 'Bevestigen'}</button>
          </div>
        </form>
      </dialog>
    </>
  )
}
