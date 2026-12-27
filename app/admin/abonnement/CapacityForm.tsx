'use client'
import { Translated, useLanguage } from '@/components/LanguageProvider'

import { useState, type FormEvent } from 'react'
import { dutchVatCents, dutchVatPercent, flexCapacity, flexPricing, flexQuote, readFlexNeeds, type PlanNeeds } from '@/lib/subscription'
import { beginCheckout, updateCapacity } from './actions'
import styles from '../setup.module.css'
import controls from '../barbr.module.css'
import { euro } from '../studioData'

export default function CapacityForm({ usage, current, setup, checkoutAvailable, testMode, trialing }: {
  usage: PlanNeeds; current?: PlanNeeds; setup: boolean; checkoutAvailable: boolean; testMode: boolean; trialing: boolean
}) {
  const { locale } = useLanguage()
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
  const vat = quote ? dutchVatCents(quote.total) : 0
  const vatRate = new Intl.NumberFormat(locale, { style: 'percent' }).format(dutchVatPercent / 100)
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
    {quote && <div className={styles.priceSummary} aria-live="polite">
      {(quote.barbers > 0 || quote.locations > 0) && <span><Translated value="Basisabonnement" /> <strong>{euro(flexPricing.base / 100, locale)}</strong></span>}
      {quote.barbers > 0 && <span><span><Translated value="Extra medewerkers" /> ({quote.barbers})</span> <strong>{euro(quote.barbers * flexPricing.barber / 100, locale)}</strong></span>}
      {quote.locations > 0 && <span><span><Translated value="Extra vestigingen" /> ({quote.locations})</span> <strong>{euro(quote.locations * flexPricing.location / 100, locale)}</strong></span>}
      <span><Translated value="Subtotaal excl. btw" /> <strong>{euro(quote.total / 100, locale)}</strong></span>
      <span><span><Translated value="Nederlandse btw" /> ({vatRate})</span> <strong>{euro(vat / 100, locale)}</strong></span>
      {(trialing) && <span><Translated value="Tijdens de proefperiode" /> <strong>{euro(0, locale)}</strong></span>}
      <span className={styles.priceTotal}>
        {trialing ? <Translated value="Daarna per maand incl. btw" /> : <Translated value="Totaal per maand incl. btw" />}
        <strong>{euro((quote.total + vat) / 100, locale)}</strong>
      </span>
      <small><Translated value="Stripe berekent de definitieve btw op basis van je factuurgegevens." /></small>
    </div>}
    {current && <small>Bij uitbreiding verrekent Stripe het resterende deel van je betaalperiode. Lagere aantallen verlagen je volgende factuur.</small>}
    {checkoutAvailable ? <button className={controls.accountBillingAction} disabled={!quote || Boolean(unchanged) || busy} type="submit">
      {busy ? 'Even geduld…' : current ? 'Bevestig wijziging' : testMode ? 'Naar Stripe-testbetaling' : 'Abonnement starten'}
    </button> : <p role="status"><Translated value={"Het betaalformulier is nog niet beschikbaar."} /></p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </form>
}
