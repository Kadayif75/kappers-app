export const languages = {
  nl: 'Nederlands',
  en: 'English',
  fr: 'Français',
  de: 'Deutsch',
} as const

export type Language = keyof typeof languages
export type LanguagePreference = string

type CatalogInfo = { name: string; file: string }
export const availableCatalogs: Record<string, CatalogInfo> = JSON.parse(process.env.NEXT_PUBLIC_BARBR_TRANSLATIONS ?? '{}')

export function localeName(locale: string) {
  const native = readLanguage(locale)
  if (native) return languages[native]
  return availableCatalogs[locale]?.name ?? locale
}

export const availableLocales = [...new Set([...Object.keys(languages), ...Object.keys(availableCatalogs)])]

export const languageCookie = 'barbr-language'
export const languageHeader = 'X-BARBR-Language'
export const intlLocale: Record<Language, string> = { nl: 'nl-NL', en: 'en-GB', fr: 'fr-FR', de: 'de-DE' }

export function readLanguage(value: unknown): Language | null {
  return typeof value === 'string' && Object.hasOwn(languages, value) ? value as Language : null
}

export function readLanguagePreference(value: unknown): LanguagePreference | null {
  return value === 'auto' ? value : readLocale(value)
}

export function readLocale(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 35) return null
  const code = value.toLowerCase()
  return readLanguage(code) ?? (Object.hasOwn(availableCatalogs, code) ? code : null)
}

export function nativeLanguage(locale: string): Language {
  return readLanguage(locale.split('-')[0]) ?? 'en'
}

export function textDirection(locale: string): 'rtl' | 'ltr' {
  const tag = locale.toLowerCase()
  return /(?:^|-)arab(?:-|$)/.test(tag) || /^(ar|ckb|dv|fa|he|iw|ps|sd|ug|ur|yi)(?:-|$)/.test(tag) ? 'rtl' : 'ltr'
}

export function requestLanguage(request: Request): Language {
  return readLanguage(request.headers.get(languageHeader)) ?? 'nl'
}

function browserLanguage(value: string) {
  const candidates = value.slice(0, 2048).split(',').map(part => {
    const [tag, weight] = part.trim().split(';', 2)
    return {
      language: readLocale(tag) ?? readLocale(tag.split('-')[0]),
      priority: weight === undefined ? 1 : Number(weight.trim().match(/^q=(\d*\.?\d+)$/i)?.[1]),
    }
  }).filter(item => item.language && item.priority > 0 && item.priority <= 1)
  return candidates.sort((a, b) => b.priority - a.priority)[0]?.language
}

export function resolveLanguage({ browser = '', localLanguages = [], preference, hint }: {
  browser?: string
  localLanguages?: readonly string[]
  preference?: LanguagePreference | null
  hint?: string | null
}) {
  const suggested = [...new Set(localLanguages.flatMap(value => {
    const language = readLocale(value) ?? availableLocales.find(locale => locale.startsWith(value.toLowerCase() + '-'))
    return language ? [language] : []
  }))]
  const automatic = browserLanguage(browser) ?? suggested[0] ?? 'en'
  return {
    automatic,
    language: (preference === 'auto' ? automatic : preference) ?? hint ?? automatic,
    preference: preference ?? null,
    multilingual: localLanguages.length > 1,
    suggested,
  }
}

export type ResolvedLanguage = ReturnType<typeof resolveLanguage>
