import { isSupportedCountry, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/max'

export function validatePhoneNumber(country: string, value: string) {
  const invalid = { valid: false, reason: 'Vul een geldig telefoonnummer voor het gekozen land in.' } as const
  if (!isSupportedCountry(country) || value.length > 40 || !/^[+\d .()-]+$/.test(value.trim())) return invalid
  const raw = value.trim().replace(/^00/, '+')
  const number = parsePhoneNumberFromString(raw, { defaultCountry: country as CountryCode, extract: false })
  if (!number?.isValid() || number.ext || number.country !== country) return invalid
  return { valid: true, formatted: number.number } as const
}

export function validateContactPhone(value: string) {
  const raw = value.trim().replace(/^00/, '+')
  if (!raw.startsWith('+')) return validatePhoneNumber('NL', raw)
  const number = parsePhoneNumberFromString(raw, { extract: false })
  return number?.country ? validatePhoneNumber(number.country, raw) : { valid: false } as const
}
