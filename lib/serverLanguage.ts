import 'server-only'
import { countries, type TCountryCode } from 'countries-list'
import { cookies, headers } from 'next/headers'
import { languageCookie, readLanguagePreference, resolveLanguage, type Language, type LanguagePreference } from './language'

export async function serverLanguage(accountPreference?: LanguagePreference | null, hint?: Language | null) {
  const [request, store] = await Promise.all([headers(), cookies()])
  const country = process.env.VERCEL === '1' ? request.get('x-vercel-ip-country') : null
  const localLanguages = country && Object.hasOwn(countries, country) ? countries[country as TCountryCode].languages : []
  return resolveLanguage({
    browser: request.get('accept-language') ?? '',
    localLanguages,
    preference: accountPreference ?? readLanguagePreference(store.get(languageCookie)?.value),
    hint,
  })
}
