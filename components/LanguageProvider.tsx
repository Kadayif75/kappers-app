'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { availableCatalogs, availableLocales, languageCookie, localeName, nativeLanguage, readLanguagePreference,
  textDirection, type Language, type LanguagePreference, type ResolvedLanguage } from '@/lib/language'
import styles from './language.module.css'
import { reviewedInterface } from '@/lib/reviewedInterface'

const words = {
  nl: { label: 'Taal', heading: 'Welke taal heeft je voorkeur?', auto: 'Automatisch', all: 'Alle talen', error: 'Je taalvoorkeur kon niet worden opgeslagen.' },
  en: { label: 'Language', heading: 'Which language do you prefer?', auto: 'Automatic', all: 'All languages', error: 'We couldn’t save your language preference.' },
  fr: { label: 'Langue', heading: 'Quelle langue préférez-vous ?', auto: 'Automatique', all: 'Toutes les langues', error: 'Votre préférence de langue n’a pas pu être enregistrée.' },
  de: { label: 'Sprache', heading: 'Welche Sprache bevorzugen Sie?', auto: 'Automatisch', all: 'Alle Sprachen', error: 'Ihre Spracheinstellung konnte nicht gespeichert werden.' },
}

type Translation = (source: string, fallback?: string) => string

const Context = createContext<{
  available: boolean
  language: Language
  locale: string
  translate: Translation
  preference: LanguagePreference | null
  saving: boolean
  error: string
  choose: (value: LanguagePreference) => void
}>({
  available: false,
  language: 'nl',
  locale: 'nl',
  translate: (source, fallback = source) => fallback,
  preference: null,
  saving: false,
  error: '',
  choose: () => {},
})

export const useLanguage = () => useContext(Context)

export function Translated({ value }: { value: string }) {
  return useLanguage().translate(value)
}

export function useLocalizedCopy<T extends object>(dictionary: Record<Language, T>) {
  const { language, translate } = useLanguage()
  return useMemo(() => {
    const local = dictionary[language]
    return Object.fromEntries(Object.entries(dictionary.nl).map(([key, source]) => [
      key, typeof source === 'string' ? translate(source, local[key as keyof T] as string) : local[key as keyof T],
    ])) as T
  }, [dictionary, language, translate])
}

function rememberLanguage(preference: LanguagePreference) {
  const secure = window.location.protocol === 'https:'
  const embedded = window.self !== window.top
  const policy = secure && embedded ? 'SameSite=None; Secure; Partitioned' : `SameSite=Lax${secure ? '; Secure' : ''}`
  document.cookie = `${languageCookie}=${preference}; Path=/; Max-Age=31536000; ${policy}`
}

export function LanguageSelect() {
  const { available, preference, saving, choose } = useLanguage()
  const copy = useLocalizedCopy(words)
  if (!available) return null
  return <select className={styles.select} aria-label={copy.label} disabled={saving}
    value={preference ?? 'auto'} onChange={event => {
      const value = readLanguagePreference(event.target.value)
      if (value) choose(value)
    }}>
    <option value="auto">{copy.auto}</option>
    {availableLocales.map(id => <option key={id} value={id} lang={id}>{localeName(id)}</option>)}
  </select>
}

export function LanguageProvider({ children, initial, account = false, root = false }: {
  children: ReactNode; initial: ResolvedLanguage; account?: boolean; root?: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  // These routes have their own provider for account preferences or a booking-link language.
  const usesRouteLanguage = root && /^\/(?:admin|cancel-booking)(?:\/|$)/.test(pathname)
  const [changed, setChanged] = useState<LanguagePreference | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [catalog, setCatalog] = useState<{ locale: string; messages: Record<string, string> } | null>(null)
  const preference = changed ?? initial.preference
  const locale = preference === 'auto' ? initial.automatic : preference ?? initial.language
  const language = nativeLanguage(locale)
  const copy = words[language]
  const translate = useCallback<Translation>((source, fallback = source) => {
    const key = source.trim()
    if (!key || locale === 'nl') return source
    const reviewed = reviewedInterface(language, key)
    if (locale === language && fallback !== source) return fallback
    if (locale === language && reviewed) return source.replace(key, () => reviewed)
    if (catalog?.locale === locale && Object.hasOwn(catalog.messages, key)) return source.replace(key, () => catalog.messages[key])
    return reviewed && fallback === source ? source.replace(key, () => reviewed) : fallback
  }, [catalog, language, locale])

  useEffect(() => {
    const file = availableCatalogs[locale]?.file
    if (!file) return
    const controller = new AbortController()
    fetch('/barbr-translations/' + file, { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then((messages: Record<string, string> | null) => {
        if (messages && !controller.signal.aborted) setCatalog({ locale, messages })
      })
      .catch(() => { /* Keep the reviewed translations if the static asset is unavailable. */ })
    return () => controller.abort()
  }, [locale])

  useEffect(() => {
    if (usesRouteLanguage) return
    const documentElement = document.documentElement
    const previous = { lang: documentElement.lang, dir: documentElement.dir }
    documentElement.lang = locale
    documentElement.dir = textDirection(locale)
    return () => {
      documentElement.lang = previous.lang
      documentElement.dir = previous.dir
    }
  }, [locale, usesRouteLanguage])

  useEffect(() => {
    if (account && preference) rememberLanguage(preference)
  }, [account, preference])

  async function choose(next: LanguagePreference) {
    if (saving) return
    setError('')
    if (account) {
      setSaving(true)
      try {
        const { error } = await createClient().auth.updateUser({ data: { barbr_language: next } })
        if (error) throw error
        rememberLanguage(next)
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

  return <Context.Provider value={{ available: true, language, locale, translate, preference, saving, error, choose }}>
    <div lang={locale} dir={textDirection(locale)} className={styles.scope}>
      {children}
      {!usesRouteLanguage && !preference && initial.multilingual && (
        <aside className={styles.notice} aria-label={translate(words.nl.label, copy.label)}>
          <strong>{translate(words.nl.heading, copy.heading)}</strong>
          <div className={styles.options}>
            {initial.suggested.map(item => (
              <button key={item} type="button" lang={item} disabled={saving} onClick={() => void choose(item)}>
                {localeName(item)}
              </button>
            ))}
            <button type="button" disabled={saving} onClick={() => void choose('auto')}>{translate(words.nl.auto, copy.auto)}</button>
          </div>
          <details open={initial.suggested.length === 0}>
            <summary>{translate(words.nl.all, copy.all)}</summary>
            <LanguageSelect />
          </details>
          {error && <p role="alert">{error}</p>}
        </aside>
      )}
    </div>
  </Context.Provider>
}
