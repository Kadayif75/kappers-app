'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { corePlanFeatures, multiLocationFeature, planFits, readPlanNeeds, type PlanNeeds, type PlanPreference, type SubscriptionPlan } from '@/lib/subscription'
import { Check } from 'lucide-react'
import { beginTestCheckout, savePlanPreference } from './actions'
import styles from '../setup.module.css'
import controls from '../barbr.module.css'

export default function PlanPreferenceForm({ current, previous, plans, usage, continueToSalon, testCheckout }: {
  current: PlanPreference | null
  previous: PlanNeeds | null
  plans: SubscriptionPlan[]
  usage: PlanNeeds
  continueToSalon: boolean
  testCheckout: boolean
}) {
  const minimum = { barbers: Math.max(1, usage.barbers), locations: Math.max(1, usage.locations) }
  const [values, setValues] = useState({
    barbers: Math.max(previous?.barbers ?? 1, minimum.barbers),
    locations: Math.max(previous?.locations ?? 1, minimum.locations),
  })
  const [needs, setNeeds] = useState<PlanNeeds | null>(null)
  const [selected, setSelected] = useState(current)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [cycle, setCycle] = useState<'month' | 'year'>('month')
  const router = useRouter()
  // The catalog is ordered from the smallest capacity to the largest.
  const recommended = needs && plans.find(plan => planFits(plan, needs))
  const compatibleSelection = needs && plans.some(plan => plan.id === selected && planFits(plan, needs))

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = readPlanNeeds(values.barbers, values.locations)
    if (!parsed) return
    setNeeds(parsed)
    setSelected(current && plans.some(plan => plan.id === current && planFits(plan, parsed)) ? current : null)
    setStatus('')
    setError('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!needs || !selected || !compatibleSelection || busy) return
    setBusy(true)
    setStatus('')
    setError('')
    try {
      if (testCheckout) {
        const result = await beginTestCheckout(selected, needs.barbers, needs.locations, cycle, continueToSalon)
        if ('url' in result && result.url) window.location.assign(result.url)
        else setError(result.error || 'Stripe Checkout kon niet worden geopend.')
        return
      }
      const problem = await savePlanPreference(selected, needs.barbers, needs.locations)
      if (problem) {
        setError(problem)
      } else if (continueToSalon) {
        router.push('/admin/locaties')
      } else {
        setStatus('Je voorkeur is opgeslagen.')
      }
    } catch {
      setError(testCheckout ? 'Stripe Checkout kon niet worden geopend.' : 'Je voorkeur kon niet worden opgeslagen. Probeer het opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  if (!needs) return <form className={styles.questions} onSubmit={compare}>
    <label>Hoeveel barbers werken in je agenda?
      <input type="number" step={1} min={minimum.barbers} required value={values.barbers || ''}
        onChange={event => setValues(current => ({ ...current, barbers: Number(event.target.value) }))} />
      <small>Tel jezelf mee als je ook afspraken aanneemt.</small>
    </label>
    <label>Hoeveel vestigingen wil je beheren?
      <input type="number" step={1} min={minimum.locations} required value={values.locations || ''}
        onChange={event => setValues(current => ({ ...current, locations: Number(event.target.value) }))} />
    </label>
    <button className={controls.accountBillingAction} type="submit">Bekijk de vier pakketten</button>
  </form>

  return <form onSubmit={save}>
    <div className={`${styles.actions} ${styles.billing}`}>
      <p>{needs.barbers} {needs.barbers === 1 ? 'barber' : 'barbers'} · {needs.locations} {needs.locations === 1 ? 'vestiging' : 'vestigingen'}</p>
      <button type="button" className={styles.skip} disabled={busy} onClick={() => setNeeds(null)}>Antwoorden wijzigen</button>
    </div>
    {recommended ? <p className={styles.feedback}>
      <strong>{recommended.name} is aanbevolen.</strong> Dit is het kleinste pakket met genoeg ruimte voor je team en vestigingen. Je kunt ook een ruimer pakket kiezen.
    </p> : <p className={styles.feedback} role="status">Geen pakket biedt ruimte aan dit team en aantal vestigingen.</p>}
    <fieldset className={styles.planOptions} aria-label="Pakketopties" disabled={busy}>
      {plans.map(plan => {
        const fits = planFits(plan, needs)
        const highlighted = plan.id === recommended?.id
        return <label className={styles.planOption} data-recommended={highlighted} data-unavailable={!fits} key={plan.id}>
          <strong>{plan.name}</strong>
          <span className={styles.planCapacity}>
            Tot {plan.max_barbers} {plan.max_barbers === 1 ? 'barber' : 'barbers'}<br />
            {plan.max_locations === 1 ? '1 vestiging' : `Tot ${plan.max_locations} vestigingen`}
          </span>
          <span className={styles.planSelect}>
            <input type="radio" name="plan" aria-label={`${plan.name} kiezen`} value={plan.id} checked={selected === plan.id} disabled={!fits}
            onChange={() => { setSelected(plan.id); setStatus(''); setError('') }} />
            <span>{selected === plan.id ? 'Geselecteerd' : fits ? 'Kies pakket' : 'Past niet bij je salon'}</span>
          </span>
          <span className={styles.planStatus}>{highlighted ? 'Aanbevolen voor jouw salon' : ''}</span>
          <span className={styles.planFeatures}>
            {(plan.max_locations > 1 ? [...corePlanFeatures, multiLocationFeature] : corePlanFeatures).map(feature =>
              <span key={feature}><Check size={15} aria-hidden="true" />{feature}</span>
            )}
          </span>
        </label>
      })}
    </fieldset>
    {testCheckout && <fieldset className={styles.questions}>
      <legend>Betaalperiode</legend>
      <label><input type="radio" name="cycle" checked={cycle === 'month'} onChange={() => setCycle('month')} /> Maandelijks</label>
      <label><input type="radio" name="cycle" checked={cycle === 'year'} onChange={() => setCycle('year')} /> Jaarlijks</label>
    </fieldset>}
    <button className={controls.accountBillingAction} disabled={!compatibleSelection || busy} type="submit">
      {testCheckout ? (busy ? 'Stripe openen…' : 'Naar Stripe-testbetaling')
        : busy ? 'Opslaan…' : continueToSalon ? 'Pakket kiezen en salon instellen' : 'Voorkeur opslaan'}
    </button>
    {status && <p className={styles.feedback} role="status">{status}</p>}
    {error && <p className={styles.feedback} role="alert">{error}</p>}
  </form>
}
