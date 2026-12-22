'use client'

import { useState } from 'react'

export default function BookingShare({ slug, origin }: { slug: string; origin: string }) {
  const [status, setStatus] = useState('')
  const path = encodeURIComponent(slug)
  const url = new URL('/' + path, origin).href
  const embedUrl = new URL('/embed/' + path, origin).href
  const embed = `<iframe src="${embedUrl}" title="Online afspraak maken" width="100%" height="740" loading="lazy" style="border: 0"></iframe>`

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setStatus(label + ' gekopieerd.')
    } catch {
      setStatus('Kopiëren is niet gelukt. Selecteer de tekst om die handmatig te kopiëren.')
    }
  }

  return <section className="panel">
    <div className="record-body booking-share">
      <h2>Deel je boekingspagina</h2>
      <label htmlFor="booking-link">Directe boekingslink</label>
      <div>
        <input id="booking-link" value={url} readOnly onFocus={event => event.currentTarget.select()} />
        <button type="button" className="button" onClick={() => void copy(url, 'Link')}>Kopieer link</button>
      </div>
      <label htmlFor="booking-embed">Boeken op je eigen website</label>
      <p>Plak deze code in een HTML-blok op je website.</p>
      <textarea id="booking-embed" rows={3} value={embed} readOnly onFocus={event => event.currentTarget.select()} />
      <div>
        <button type="button" className="button" onClick={() => void copy(embed, 'Insluitcode')}>Kopieer insluitcode</button>
        <a className="button" href={embedUrl} target="_blank" rel="noopener noreferrer">Open widget</a>
      </div>
      {status && <p role="status">{status}</p>}
    </div>
  </section>
}
