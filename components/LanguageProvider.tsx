'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { languageCookie, languages, readLanguagePreference, type LanguagePreference, type ResolvedLanguage } from '@/lib/language'
import styles from './language.module.css'

const words = {
  nl: { label: 'Taal', heading: 'Welke taal heeft je voorkeur?', auto: 'Automatisch', all: 'Alle talen', error: 'Je taalvoorkeur kon niet worden opgeslagen.' },
  en: { label: 'Language', heading: 'Which language do you prefer?', auto: 'Automatic', all: 'All languages', error: 'We couldn’t save your language preference.' },
  fr: { label: 'Langue', heading: 'Quelle langue préférez-vous ?', auto: 'Automatique', all: 'Toutes les langues', error: 'Votre préférence de langue n’a pas pu être enregistrée.' },
  de: { label: 'Sprache', heading: 'Welche Sprache bevorzugen Sie?', auto: 'Automatisch', all: 'Alle Sprachen', error: 'Ihre Spracheinstellung konnte nicht gespeichert werden.' },
}

const Context = createContext<{
  available: boolean
  language: ResolvedLanguage['language']
  preference: LanguagePreference | null
  saving: boolean
  error: string
  choose: (value: LanguagePreference) => void
}>({
  available: false,
  language: 'nl',
  preference: null,
  saving: false,
  error: '',
  choose: () => {},
})

export const useLanguage = () => useContext(Context)

function rememberLanguage(preference: LanguagePreference) {
  const secure = window.location.protocol === 'https:'
  const embedded = window.self !== window.top
  const policy = secure && embedded ? 'SameSite=None; Secure; Partitioned' : `SameSite=Lax${secure ? '; Secure' : ''}`
  document.cookie = `${languageCookie}=${preference}; Path=/; Max-Age=31536000; ${policy}`
}

export function LanguageSelect() {
  const { available, language, preference, saving, choose } = useLanguage()
  if (!available) return null
  return <select className={styles.select} aria-label={words[language].label} disabled={saving}
    value={preference ?? 'auto'} onChange={event => {
      const value = readLanguagePreference(event.target.value)
      if (value) choose(value)
    }}>
    <option value="auto">{words[language].auto}</option>
    {Object.entries(languages).map(([id, name]) => <option key={id} value={id} lang={id}>{name}</option>)}
  </select>
}

export function LanguageProvider({ children, initial, account = false }: {
  children: ReactNode; initial: ResolvedLanguage; account?: boolean
}) {
  const router = useRouter()
  const [changed, setChanged] = useState<LanguagePreference | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const preference = changed ?? initial.preference
  const language = preference === 'auto' ? initial.automatic : preference ?? initial.language
  const copy = words[language]

  useEffect(() => {
    const previous = document.documentElement.lang
    document.documentElement.lang = language
    return () => { document.documentElement.lang = previous }
  }, [language])

  async function choose(next: LanguagePreference) {
    if (saving) return
    setError('')
    if (account) {
      setSaving(true)
      try {
        const { error } = await createClient().auth.updateUser({ data: { barbr_language: next } })
        if (error) throw error
        setChanged(next)
        router.refresh()
      } catch {
        setError(copy.error)
      } finally {
        setSaving(false)
      }
    } else {
      rememberLanguage(next)
      setChanged(next)
    }
  }

  return <Context.Provider value={{ available: true, language, preference, saving, error, choose }}>
    <div lang={language} className={styles.scope}>
      {children}
      {!preference && initial.multilingual && (
        <aside className={styles.notice} aria-label={copy.label}>
          <strong>{copy.heading}</strong>
          <div className={styles.options}>
            {initial.suggested.map(item => (
              <button key={item} type="button" lang={item} disabled={saving} onClick={() => void choose(item)}>
                {languages[item]}
              </button>
            ))}
            <button type="button" disabled={saving} onClick={() => void choose('auto')}>{copy.auto}</button>
          </div>
          <details open={initial.suggested.length === 0}>
            <summary>{copy.all}</summary>
            <LanguageSelect />
          </details>
          {error && <p role="alert">{error}</p>}
        </aside>
      )}
    </div>
  </Context.Provider>
}
