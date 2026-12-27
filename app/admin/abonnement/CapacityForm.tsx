'use client'
import { Translated } from '@/components/LanguageProvider'

import { useState, type FormEvent } from 'react'
import { flexCapacity, flexPricing, flexQuote, readFlexNeeds, type PlanNeeds } from '@/lib/subscription'
import { beginCheckout, updateCapacity } from './actions'
import styles from '../setup.module.css'
import controls from '../barbr.module.css'
import { euro } from '../studioData'

export default function CapacityForm({ usage, current, setup, checkoutAvailable, testMode }: {
  usage: PlanNeeds; current?: PlanNeeds; setup: boolean; checkoutAvailable: boolean; testMode: boolean
}) {
  const minimum = flexQuote(usage)
  const previous = current ? flexQuote(current) : null
  const [barbers, setBarbers] = useState(String(Math.max(previous?.barbers ?? 0, minimum.barbers)))
  const [locations, setLocations] = useState(String(Math.max(previous?.locations ?? 0, minimum.locations)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const extras = { barbers: Number(barbers), locations: Number(locations) }
  const capacity = flexCapacity(extras)
  const needs = barbers && locations && extras.barbers >= minimum.barbers && extras.locations >= minimum.locations
    ? readFlexNeeds(capacity.barbers, capacity.locations) : null
  const quote = needs ? flexQuote(needs) : null
  const hasExtras = Boolean(quote && (quote.barbers || quote.locations))
  const unchanged = current && needs?.barbers === current.barbers && needs.locations === current.locations

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!needs || !quote || busy || unchanged || !checkoutAvailable) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = current ? await updateCapacity(needs.barbers, needs.locations, current.barbers, current.locations)
        : await beginCheckout(needs.barbers, needs.locations, setup)
      if ('url' in result && result.url) window.location.assign(result.url)
      else if ('error' in result && result.error) setError(result.error)
      else if ('message' in result && result.message) setNotice(result.message)
    } catch {
      setError('De aanvraag is niet gelukt. Probeer het opnieuw.')
    } finally { setBusy(false) }
  }

  return <form className={styles.subscriptionForm} onSubmit={submit}>
    <details className={styles.subscriptionExtras} open={Boolean(minimum.barbers || minimum.locations || previous?.barbers || previous?.locations)}>
      <summary>{current ? 'Extra’s aanpassen' : 'Extra’s toevoegen (optioneel)'}</summary>
      <div className={styles.extraRows}>
        {(minimum.barbers > 0 || minimum.locations > 0) && <p><Translated value={"Extra’s die je al gebruikt, zijn vooraf ingevuld."} /></p>}
        <label><span><Translated value={"Extra medewerkers"} /> <small>{euro(flexPricing.barber / 100)} <Translated value={"per medewerker per maand"} /></small></span>
          <input type="number" min={minimum.barbers} step={1} required value={barbers} disabled={busy}
            onChange={event => setBarbers(event.target.value)} />
        </label>
        <label><span><Translated value={"Extra vestigingen"} /> <small>{euro(flexPricing.location / 100)} <Translated value={"per vestiging per maand"} /></small></span>
          <input type="number" min={minimum.locations} step={1} required value={locations} disabled={busy}
            onChange={event => setLocations(event.target.value)} />
        </label>
      </div>
    </details>
    <div className={styles.priceSummary} aria-live="polite">
      {hasExtras && <span><Translated value={"Basisabonnement"} /> <strong>{euro(flexPricing.base / 100)}</strong></span>}
      {quote && <>
        {quote.barbers > 0 && <span><Translated value={"Extra medewerkers ("} />{quote.barbers}) <strong>{euro(quote.barbers * flexPricing.barber / 100)}</strong></span>}
        {quote.locations > 0 && <span><Translated value={"Extra vestigingen ("} />{quote.locations}) <strong>{euro(quote.locations * flexPricing.location / 100)}</strong></span>}
        <span className={hasExtras ? styles.priceTotal : undefined}><Translated value={"Per maand excl. btw"} /> <strong>{euro(quote.total / 100)}</strong></span>
      </>}
    </div>
    {current && <small>Bij uitbreiding verrekent Stripe het resterende deel van je betaalperiode. Lagere aantallen verlagen je volgende factuur.</small>}
    {checkoutAvailable ? <button className={controls.accountBillingAction} disabled={!quote || Boolean(unchanged) || busy} type="submit">
      {busy ? 'Even geduld…' : current ? 'Bevestig wijziging' : testMode ? 'Naar Stripe-testbetaling' : 'Abonnement starten'}
    </button> : <p role="status"><Translated value={"Het betaalformulier is nog niet beschikbaar."} /></p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </form>
}
