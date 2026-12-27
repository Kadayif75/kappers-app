'use client'
import { Translated } from '@/components/LanguageProvider'
import { setTheme, useTheme } from '@/lib/theme'

import { useState, type FormEvent, type ReactNode } from 'react'
import { createClient as createIsolatedClient } from '@supabase/supabase-js'
import { useRouter } from 'next/navigation'
import { ChevronRight, Monitor, Moon, Sun } from 'lucide-react'
import useSWR from 'swr'
import type { AccountPreferences } from '@/lib/accountPreferences'
import { isName } from '@/lib/inputValidation'
import { createClient } from '@/lib/supabase/client'
import styles from './barbr.module.css'

function AccountForm({ title, children, submitLabel, onSave }: {
  title: string
  children?: ReactNode
  submitLabel: string
  onSave: (form: FormData) => Promise<string>
}) {
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      setMessage(await onSave(new FormData(form)))
      for (const field of form.querySelectorAll<HTMLInputElement>('input[type=password]')) field.value = ''
    } catch (problem) {
      setError(true)
      setMessage(problem instanceof Error ? problem.message : 'Probeer het opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  return <form className={styles.accountForm} onSubmit={submit}>
    <fieldset disabled={busy}>
      <legend>{title}</legend>
      {children}
      <button className={styles.accountLink} type="submit">{busy ? 'Bezig…' : submitLabel}</button>
    </fieldset>
    {message && <p className={styles.accountFormMessage} role={error ? 'alert' : 'status'}>{message}</p>}
  </form>
}

function AccountDisclosure({ label, value, children }: { label: string; value?: string; children: ReactNode }) {
  return <details className={styles.accountDisclosure}>
    <summary className={styles.accountSettingRow}>
      <span>{label}</span>
      <span className={styles.accountSettingValue}>{value}<ChevronRight size={15} aria-hidden="true" /></span>
    </summary>
    {children}
  </details>
}

export function ProfileForms({ name, email }: { name: string; email?: string }) {
  const router = useRouter()

  return <>
    <AccountDisclosure label="Volledige naam" value={name}>
      <AccountForm title="Naam wijzigen" submitLabel="Naam opslaan" onSave={async form => {
        const fullName = String(form.get('name') ?? '').trim()
        if (!isName(fullName, 100)) throw Error('Vul een geldige naam van maximaal 100 tekens in.')
        const { error } = await createClient().auth.updateUser({ data: { full_name: fullName } })
        if (error) throw Error('Je naam kon niet worden opgeslagen.')
        router.refresh()
        return 'Je naam is opgeslagen.'
      }}>
        <label><Translated value={"Volledige naam"} /> <input name="name" autoComplete="name" defaultValue={name} required maxLength={100} /></label>
      </AccountForm>
    </AccountDisclosure>
    <AccountDisclosure label="E-mail" value={email}>
      <AccountForm title="E-mailadres wijzigen" submitLabel="Wijziging aanvragen" onSave={async form => {
        const address = String(form.get('email') ?? '').trim()
        if (!address || address.toLowerCase() === email?.toLowerCase()) throw Error('Vul een nieuw e-mailadres in.')
        const response = await fetch('/api/account/email', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: address }),
        })
        if (!response.ok) {
          const result = await response.json()
          throw Error(result.error || 'De wijziging kon niet worden aangevraagd.')
        }
        return 'Volg de bevestigingslinks in je mailbox om het nieuwe adres in te stellen.'
      }}>
        <label><Translated value={"Nieuw e-mailadres"} /> <input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      </AccountForm>
    </AccountDisclosure>
  </>
}

export function SecurityForms({ email }: { email?: string }) {
  return <>
    <SessionList />
    {email && <AccountDisclosure label="Wachtwoord wijzigen">
      <AccountForm title="Nieuw wachtwoord" submitLabel="Wachtwoord opslaan" onSave={async form => {
        const current = String(form.get('current') ?? '')
        const password = String(form.get('password') ?? '')
        if (password !== form.get('confirmation')) throw Error('De nieuwe wachtwoorden komen niet overeen.')
        if (password === current || password.length < 8 || new TextEncoder().encode(password).length > 72) {
          throw Error('Kies een ander wachtwoord van minimaal 8 tekens dat niet te lang is.')
        }
        const auth = createIsolatedClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'barbr-password-check' },
        }).auth
        const { error: checkError } = await auth.signInWithPassword({ email, password: current })
        if (checkError) throw Error('Je huidige wachtwoord kon niet worden gecontroleerd.')
        const { error: signOutError } = await auth.signOut({ scope: 'local' })
        if (signOutError) throw Error('De controle kon niet worden afgerond. Probeer het opnieuw.')
        const { error } = await createClient().auth.updateUser({ password, current_password: current })
        if (error) throw Error('Je wachtwoord kon niet worden gewijzigd. Log opnieuw in en probeer het nog eens.')
        return 'Je wachtwoord is gewijzigd.'
      }}>
        <label><Translated value={"Huidig wachtwoord"} /> <input name="current" type="password" autoComplete="current-password" required /></label>
        <label><Translated value={"Nieuw wachtwoord"} /> <input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
        <label><Translated value={"Herhaal nieuw wachtwoord"} /> <input name="confirmation" type="password" autoComplete="new-password" minLength={8} required /></label>
      </AccountForm>
    </AccountDisclosure>}
    <AccountDisclosure label="Overal uitloggen">
      <AccountForm title="Uitloggen bevestigen" submitLabel="Overal uitloggen" onSave={async () => {
        const { error } = await createClient().auth.signOut({ scope: 'global' })
        if (error) throw Error('Uitloggen op alle apparaten is mislukt.')
        window.location.replace('/login')
        return 'Je bent uitgelogd.'
      }}>
        <label className={styles.accountCheck}>
          <input type="checkbox" required /> <Translated value={"Ik wil ook op dit apparaat uitloggen."} />
        </label>
      </AccountForm>
    </AccountDisclosure>
  </>
}

type SessionListData = {
  sessions: { current: boolean; device: string; signedInAt: string | null; refreshedAt: string | null }[]
  partial: boolean
}

const sessionDate = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Amsterdam' })

function SessionList() {
  const { data, error } = useSWR<SessionListData>('/api/account/sessions', async (url: string) => {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) throw Error('Sessies ophalen is niet gelukt.')
    return response.json()
  })

  return <section className={styles.accountSessionSection}>
    <h4><Translated value={"Waar je bent ingelogd"} /></h4>
    {error ? <p role="alert"><Translated value={"Sessies ophalen is niet gelukt."} /></p> : !data ? <p role="status"><Translated value={"Sessies laden…"} /></p> : <>
      <div className={styles.accountSessionTable}>
        <table>
          <thead><tr><th scope="col"><Translated value={"Browser"} /></th><th scope="col"><Translated value={"Aangemeld"} /></th><th scope="col"><Translated value={"Laatst vernieuwd"} /></th></tr></thead>
          <tbody>{data.sessions.map((session, index) => (
            <tr key={index}>
              <th scope="row">{session.device}{session.current && <span className={styles.accountStatus}><Translated value={"Deze sessie"} /></span>}</th>
              <td>{session.signedInAt ? sessionDate.format(new Date(session.signedInAt)) : '—'}</td>
              <td>{session.refreshedAt ? sessionDate.format(new Date(session.refreshedAt)) : '—'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {data.partial && <p><Translated value={"Op dit moment is alleen deze sessie zichtbaar."} /></p>}
    </>}
  </section>
}

const themes = [
  { value: 'dark', label: 'Donker', icon: Moon },
  { value: 'light', label: 'Licht', icon: Sun },
  { value: 'system', label: 'Systeem', icon: Monitor },
] as const

export function AppearanceForm({ theme }: { theme: AccountPreferences['theme'] }) {
  const router = useRouter()
  const active = useTheme() ?? theme
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')

  async function choose(value: AccountPreferences['theme']) {
    if (saving || active === value) return
    setSaving(true)
    setProblem('')
    setTheme(value)
    try {
      const { error } = await createClient().auth.updateUser({ data: { barbr_theme: value } })
      if (error) throw error
      router.refresh()
    } catch {
      setTheme(active)
      setProblem('Je kleurmodus kon niet worden opgeslagen. Probeer het opnieuw.')
    } finally {
      setSaving(false)
    }
  }

  return <fieldset className={styles.appearance} disabled={saving}>
    <legend><Translated value={"Kleurmodus"} /></legend>
    <div className={styles.accountThemeOptions}>
      {themes.map(({ value, label, icon: Icon }) => (
        <label key={value} data-choice={value}>
          <input type="radio" name="theme" value={value} checked={active === value} onChange={() => void choose(value)} />
          <span className={styles.themePreview} aria-hidden="true"><i /><i /><i /></span>
          <span className={styles.themeLabel}><Icon size={15} aria-hidden="true" /> {label}</span>
        </label>
      ))}
    </div>
    {saving && <p className={styles.accountFormMessage} role="status"><Translated value={"Voorkeur opslaan…"} /></p>}
    {problem && <p className={styles.accountFormMessage} role="alert">{problem}</p>}
  </fieldset>
}

export function PreferencesForm({ preferences }: { preferences: AccountPreferences }) {
  const router = useRouter()
  return <AccountForm title="Dashboardvoorkeuren" submitLabel="Voorkeuren opslaan" onSave={async form => {
    const { error } = await createClient().auth.updateUser({ data: {
      barbr_start_page: form.get('startPage') === 'agenda' ? 'agenda' : 'dashboard',
      barbr_dashboard_notifications: form.has('notifications'),
    } })
    if (error) throw Error('Je voorkeuren konden niet worden opgeslagen.')
    router.refresh()
    return 'Je voorkeuren zijn opgeslagen.'
  }}>
    <label><Translated value={"Startscherm na inloggen"} />
      <select name="startPage" defaultValue={preferences.startPage}>
        <option value="dashboard"><Translated value={"Overzicht"} /></option>
        <option value="agenda"><Translated value={"Agenda"} /></option>
      </select>
    </label>
    <label className={styles.accountCheck}><input name="notifications" type="checkbox" defaultChecked={preferences.notifications} /> <Translated value={"Pop-upmeldingen en bijbehorende geluiden in het dashboard"} /></label>
  </AccountForm>
}
