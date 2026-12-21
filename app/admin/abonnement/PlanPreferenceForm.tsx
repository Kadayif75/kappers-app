'use client'

import { useState, type FormEvent } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { PlanPreference } from '@/lib/subscription'
import styles from '../setup.module.css'
import controls from '../barbr.module.css'

const plans = [
  { value: 'single', title: 'Eén salon', description: 'Voor één vestiging met een agenda, team en online boekingspagina.' },
  { value: 'business', title: 'Business', description: 'Voor meerdere vestigingen onder hetzelfde account.' },
] as const

export default function PlanPreferenceForm({ current }: { current: PlanPreference | null }) {
  const [selected, setSelected] = useState(current)
  const [saved, setSaved] = useState(current)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || selected === saved || busy) return
    setBusy(true)
    setStatus('')
    setError('')
    try {
      const { error } = await createClient().auth.updateUser({ data: { barbr_plan_preference: selected } })
      if (error) throw error
      setSaved(selected)
      setStatus('Je voorkeur is opgeslagen.')
    } catch {
      setError('Je voorkeur kon niet worden opgeslagen. Probeer het opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  return <form onSubmit={save}>
    <fieldset className={styles.options} aria-label="Pakketopties" disabled={busy}>
      {plans.map(plan => <label className={styles.option} key={plan.value}>
        <input type="radio" name="plan" value={plan.value} checked={selected === plan.value}
          onChange={() => { setSelected(plan.value); setStatus(''); setError('') }} />
        <span><strong>{plan.title}</strong><span>{plan.description}</span></span>
      </label>)}
    </fieldset>
    <button className={controls.accountBillingAction} disabled={!selected || selected === saved || busy} type="submit">
      {busy ? 'Opslaan…' : 'Voorkeur opslaan'}
    </button>
    {status && <p className={styles.feedback} role="status">{status}</p>}
    {error && <p className={styles.feedback} role="alert">{error}</p>}
  </form>
}
