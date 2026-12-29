'use client'
import { Translated, useLanguage } from '@/components/LanguageProvider'

import { useState, type FormEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { dutchVatPercent, flexCapacity, flexPricing, flexQuote, readFlexNeeds, type PlanNeeds } from '@/lib/subscription'
import { beginCheckout, updateCapacity } from './actions'
import styles from '../setup.module.css'
import controls from '../barbr.module.css'
import { euro } from '../studioData'

export default function CapacityForm({ usage, current, setup, checkoutAvailable, baseTaxInclusive, testMode, trialing }: {
  usage: PlanNeeds; current?: PlanNeeds; setup: boolean; checkoutAvailable: boolean; testMode: boolean
  baseTaxInclusive: boolean; trialing: boolean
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
  const quote = needs ? flexQuote(needs, baseTaxInclusive) : null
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
      <summary className={styles.disclosureSummary}>
        {current ? <Translated value="Extra’s aanpassen" /> : <Translated value="Extra’s toevoegen (optioneel)" />}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className={styles.extraRows}>
        {(minimum.barbers > 0 || minimum.locations > 0) && <p><Translated value={"Extra’s die je al gebruikt, zijn vooraf ingevuld."} /></p>}
        <label><span><Translated value="Extra medewerkers" /> <small>{euro(flexPricing.barber / 100, locale)} <Translated value="per extra per maand excl. btw" /></small></span>
          <input type="number" min={minimum.barbers} step={1} required value={barbers} disabled={busy}
            onChange={event => setBarbers(event.target.value)} />
        </label>
        <label><span><Translated value="Extra vestigingen" /> <small>{euro(flexPricing.location / 100, locale)} <Translated value="per extra per maand excl. btw" /></small></span>
          <input type="number" min={minimum.locations} step={1} required value={locations} disabled={busy}
            onChange={event => setLocations(event.target.value)} />
        </label>
      </div>
    </details>
    {quote && <section className={styles.priceSummary} aria-labelledby="subscription-monthly-total">
      <div className={styles.priceOverview} aria-live="polite" aria-atomic="true">
        {trialing && <p className={styles.trialPrice}>
          <Translated value="Tijdens de proefperiode" /> <strong>{euro(0, locale)}</strong>
        </p>}
        <div className={styles.priceTotal}>
          <div>
            <h2 id="subscription-monthly-total">
              {trialing ? <Translated value="Maandbedrag na je proefperiode" /> : <Translated value="Maandbedrag" />}
            </h2>
            <p><Translated value="Inclusief Nederlandse btw" /> ({vatRate})</p>
          </div>
          <strong>{euro(quote.total / 100, locale)}</strong>
        </div>
      </div>
      <details className={styles.priceDetails}>
        <summary className={styles.disclosureSummary}>
          <Translated value="Prijsopbouw" />
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <dl className={styles.priceBreakdown}>
          <div><dt><Translated value={baseTaxInclusive ? 'Basisabonnement incl. btw' : 'Basisabonnement excl. btw'} /></dt><dd>{euro(flexPricing.base / 100, locale)}</dd></div>
          {quote.barbers > 0 && <div><dt><Translated value="Extra medewerkers" /> ({quote.barbers})</dt><dd>{euro(quote.barbers * flexPricing.barber / 100, locale)} <Translated value="excl. btw" /></dd></div>}
          {quote.locations > 0 && <div><dt><Translated value="Extra vestigingen" /> ({quote.locations})</dt><dd>{euro(quote.locations * flexPricing.location / 100, locale)} <Translated value="excl. btw" /></dd></div>}
          <div><dt><Translated value={baseTaxInclusive ? 'Waarvan Nederlandse btw' : 'Nederlandse btw'} /> ({vatRate})</dt><dd>{euro(quote.vat / 100, locale)}</dd></div>
        </dl>
      </details>
      <p className={styles.taxNote}><Translated value="Stripe berekent de definitieve btw op basis van je factuurgegevens." /></p>
    </section>}
    {current && <small>Bij uitbreiding verrekent Stripe het resterende deel van je betaalperiode. Lagere aantallen verlagen je volgende factuur.</small>}
    {checkoutAvailable ? <button className={controls.accountBillingAction} disabled={!quote || Boolean(unchanged) || busy} type="submit">
      {busy ? 'Even geduld…' : current ? 'Bevestig wijziging' : testMode ? 'Naar Stripe-testbetaling' : 'Abonnement starten'}
    </button> : <p className={styles.checkoutStatus} role="status"><Translated value="Het betaalformulier is nog niet beschikbaar." /></p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </form>
}
