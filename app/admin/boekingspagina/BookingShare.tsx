'use client'
import { Translated } from '@/components/LanguageProvider'

import { useState, type FormEvent } from 'react'
import { saveEmbedOrigins } from './actions'

export default function BookingShare({ salonId, slug, origin, canDownloadQr, embedOrigins, embedPolicyError }: {
  salonId: string; slug: string; origin: string; canDownloadQr: boolean;
  embedOrigins?: string[] | null; embedPolicyError: boolean
}) {
  const [status, setStatus] = useState('')
  const [generatingQr, setGeneratingQr] = useState(false)
  const [savingSites, setSavingSites] = useState(false)
  const [sitesError, setSitesError] = useState('')
  const [sitesStatus, setSitesStatus] = useState('')
  const path = encodeURIComponent(slug)
  const url = new URL('/' + path, origin).href
  const embedUrl = new URL('/embed/id/' + encodeURIComponent(salonId), origin).href
  const scriptUrl = new URL('/barbr-widget.js', origin).href
  const embed = `<iframe data-barbr-widget src="${embedUrl}" title="Online afspraak maken" width="100%" height="740" loading="lazy" style="border: 0"></iframe>\n<script src="${scriptUrl}" defer></script>`

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setStatus(label + ' gekopieerd.')
    } catch {
      setStatus('Kopiëren is niet gelukt. Selecteer de tekst om die handmatig te kopiëren.')
    }
  }

  async function downloadQr() {
    setGeneratingQr(true)
    setStatus('')
    try {
      const { toDataURL } = await import('qrcode')
      const image = await toDataURL(url, { width: 720, margin: 4, errorCorrectionLevel: 'M' })
      const download = document.createElement('a')
      download.href = image
      download.download = `boeking-${path}.png`
      download.click()
      setStatus('Je QR-code is gedownload.')
    } catch {
      setStatus('De QR-code kon niet worden gemaakt. Probeer het opnieuw.')
    } finally {
      setGeneratingQr(false)
    }
  }

  async function saveSites(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingSites) return
    setSavingSites(true)
    setSitesError('')
    setSitesStatus('')
    try {
      const error = await saveEmbedOrigins(salonId, new FormData(event.currentTarget))
      if (error) setSitesError(error)
      else setSitesStatus('Toegestane websites opgeslagen.')
    } catch {
      setSitesError('Opslaan is niet gelukt. Probeer het opnieuw.')
    } finally {
      setSavingSites(false)
    }
  }

  return <section className="panel">
    <div className="record-body booking-share">
      <h2><Translated value={"Deel je boekingspagina"} /></h2>
      <label htmlFor="booking-link"><Translated value={"Directe boekingslink"} /></label>
      <div>
        <input id="booking-link" value={url} readOnly onFocus={event => event.currentTarget.select()} />
        <button type="button" className="button" onClick={() => void copy(url, 'Link')}><Translated value={"Kopieer link"} /></button>
        {canDownloadQr && <button type="button" className="button" disabled={generatingQr} onClick={() => void downloadQr()}>
          {generatingQr ? 'QR-code maken…' : 'Download QR-code'}
        </button>}
      </div>
      <label id="booking-widget" htmlFor="booking-embed"><Translated value={"Boeken op je eigen website"} /></label>
      <p><Translated value={"Plak deze code in een HTML-blok op je website."} /></p>
      <textarea id="booking-embed" rows={4} value={embed} readOnly onFocus={event => event.currentTarget.select()} />
      <div>
        <button type="button" className="button" onClick={() => void copy(embed, 'Insluitcode')}><Translated value={"Kopieer insluitcode"} /></button>
        <a className="button" href={embedUrl} target="_blank" rel="noopener noreferrer"><Translated value={"Open widget"} /></a>
      </div>
      {status && <p role="status">{status}</p>}
      {embedOrigins !== undefined && <form className="booking-embed-policy" onSubmit={saveSites}>
        <label htmlFor="booking-origins"><Translated value={"Toegestane websites"} /></label>
        {embedOrigins === null && <p><Translated value={"Deze widget is momenteel beschikbaar op alle HTTPS-websites. Sla een lijst op om de toegang te beperken."} /></p>}
        {embedOrigins?.length === 0 && <p><Translated value="Voeg een website toe en sla die op om insluiten aan te zetten." /></p>}
        <p id="booking-origins-hint"><Translated value={"Vul één website per regel in. Voeg ieder subdomein apart toe. Een lege lijst schakelt insluiten uit."} /></p>
        <textarea id="booking-origins" name="origins" rows={3} maxLength={3000} placeholder="https://www.jesalon.nl"
          aria-describedby="booking-origins-hint" defaultValue={embedOrigins?.join('\n') ?? ''} disabled={savingSites} />
        <button type="submit" className="button button-primary" disabled={savingSites}>{savingSites ? 'Opslaan…' : 'Websites opslaan'}</button>
        {sitesError && <p role="alert">{sitesError}</p>}
        {sitesStatus && <p role="status">{sitesStatus}</p>}
      </form>}
      {embedOrigins === undefined && !embedPolicyError && <p><Translated value="De saloneigenaar beheert welke websites de widget mogen insluiten." /></p>}
      {embedPolicyError && <p role="alert"><Translated value={"De toegestane websites konden niet worden geladen."} /></p>}
    </div>
  </section>
}
