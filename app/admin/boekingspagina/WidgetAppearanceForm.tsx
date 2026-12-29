'use client'

import { useState, type FormEvent } from 'react'
import { Translated } from '@/components/LanguageProvider'
import preview from '@/components/booking.module.css'
import { widgetMode, widgetStyle, type WidgetAppearance } from '@/lib/widgetAppearance'
import { saveWidgetAppearance } from './actions'

const modes = [
  ['website', 'Website volgen'], ['system', 'Systeem volgen'], ['light', 'Licht'], ['dark', 'Donker'],
] as const

export default function WidgetAppearanceForm({ initial, salonId, salonName }: {
  initial: WidgetAppearance; salonId: string; salonName: string
}) {
  const [theme, setTheme] = useState(initial)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function update(changes: Partial<WidgetAppearance>) {
    setTheme(current => ({ ...current, ...changes }))
    setStatus('')
    setError('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setStatus('')
    setError('')
    try {
      const problem = await saveWidgetAppearance(salonId, new FormData(event.currentTarget))
      if (problem) setError(problem)
      else setStatus('Widgetthema opgeslagen.')
    } catch {
      setError('Het widgetthema kon niet worden opgeslagen. Probeer het opnieuw.')
    } finally {
      setSaving(false)
    }
  }

  return <section className="panel widget-appearance" aria-labelledby="widget-appearance-title">
    <div className="record-body">
      <h2 id="widget-appearance-title"><Translated value="Uiterlijk van je widget" /></h2>
      <div className="widget-appearance-grid">
        <form className="widget-appearance-fields" onSubmit={save}>
          <label><Translated value="Thema" />
            <select name="mode" value={theme.mode} disabled={saving} onChange={event => {
              const mode = widgetMode(event.currentTarget.value)
              if (mode) update({ mode })
            }}>
              {modes.map(([value, label]) => <option key={value} value={value}><Translated value={label} /></option>)}
            </select>
          </label>
          {theme.mode === 'website' && <p><Translated value="De embedcode neemt de kleuren van je website over. Je keuzes hieronder worden gebruikt als die kleuren niet beschikbaar zijn." /></p>}
          {(['background', 'accent'] as const).map(field => <div className="widget-color-field" key={field}>
            <label htmlFor={`widget-${field}`}><Translated value={field === 'background' ? 'Achtergrondkleur' : 'Accentkleur'} /></label>
            <input id={`widget-${field}`} type="color" value={theme[field] ?? (field === 'background' ? '#111110' : '#dfbc98')}
              onChange={event => update({ [field]: event.currentTarget.value })} disabled={saving} />
            <input type="hidden" name={field} value={theme[field] ?? ''} />
            <button type="button" className="button" disabled={saving || !theme[field]} onClick={() => update({ [field]: null })}>
              <Translated value="Standaard" />
            </button>
          </div>)}
          <label className="widget-transparent-field">
            <input type="checkbox" name="transparent" checked={theme.transparent} disabled={saving}
              onChange={event => update({ transparent: event.currentTarget.checked })} />
            <Translated value="Transparante achtergrond" />
          </label>
          <label><Translated value="Hoekafronding" />
            <input type="range" name="radius" min={0} max={24} value={theme.radius} disabled={saving}
              onChange={event => update({ radius: event.currentTarget.valueAsNumber })} />
          </label>
          <button type="submit" className="button button-primary" disabled={saving}>
            <Translated value={saving ? 'Opslaan…' : 'Thema opslaan'} />
          </button>
          {status && <p role="status"><Translated value={status} /></p>}
          {error && <p role="alert"><Translated value={error} /></p>}
        </form>
        <div className="widget-preview-panel">
          <p><Translated value={theme.mode === 'website' ? 'Voorbeeld van je terugvalthema' : 'Live voorbeeld'} /></p>
          <div className={preview.widgetPreview} style={widgetStyle(theme)} data-transparent={theme.transparent || undefined}>
            <h3>{salonName}</h3>
            <div className={preview.choice}><span><strong><Translated value="Knippen" /></strong><small>30 min</small></span><strong>€ 30,00</strong></div>
            <span className={preview.primary}><Translated value="Afspraak boeken" /></span>
          </div>
        </div>
      </div>
    </div>
  </section>
}
