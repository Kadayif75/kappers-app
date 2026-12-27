export const languages = {
  nl: 'Nederlands',
  en: 'English',
  fr: 'Français',
  de: 'Deutsch',
} as const

export type Language = keyof typeof languages
export type LanguagePreference = Language | 'auto'

export const languageCookie = 'barbr-language'
export const languageHeader = 'X-BARBR-Language'
export const intlLocale: Record<Language, string> = { nl: 'nl-NL', en: 'en-GB', fr: 'fr-FR', de: 'de-DE' }

export function readLanguage(value: unknown): Language | null {
  return typeof value === 'string' && Object.hasOwn(languages, value) ? value as Language : null
}

export function readLanguagePreference(value: unknown): LanguagePreference | null {
  return value === 'auto' ? value : readLanguage(value)
}

export function requestLanguage(request: Request): Language {
  return readLanguage(request.headers.get(languageHeader)) ?? 'nl'
}

function browserLanguage(value: string) {
  const candidates = value.slice(0, 2048).split(',').map(part => {
    const [tag, weight] = part.trim().split(';', 2)
    return {
      language: readLanguage(tag.toLowerCase().split('-')[0]),
      priority: weight === undefined ? 1 : Number(weight.trim().match(/^q=(\d*\.?\d+)$/i)?.[1]),
    }
  }).filter(item => item.language && item.priority > 0 && item.priority <= 1)
  return candidates.sort((a, b) => b.priority - a.priority)[0]?.language
}

export function resolveLanguage({ browser = '', localLanguages = [], preference, hint }: {
  browser?: string
  localLanguages?: readonly string[]
  preference?: LanguagePreference | null
  hint?: Language | null
}) {
  const suggested = [...new Set(localLanguages.flatMap(value => {
    const language = readLanguage(value)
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
