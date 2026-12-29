export function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
}

export function isPlainText(value: unknown, maxLength: number, multiline = false): value is string {
  if (typeof value !== 'string' || value.length > maxLength) return false
  const text = multiline ? value.replace(/[\n\r\t]/g, '') : value
  return !/\p{Cc}/u.test(text)
}

export function isName(value: unknown, maxLength = 150): value is string {
  return isStructuredName(value, maxLength, /^[\p{L}\p{M} .'’\-–]+$/u)
}

function isStructuredName(value: unknown, maxLength: number, characters: RegExp): value is string {
  return isPlainText(value, maxLength) && /\p{L}/u.test(value) &&
    !/[\p{Extended_Pictographic}\p{Default_Ignorable_Code_Point}\u20e3]/u.test(value) && characters.test(value.trim())
}

export const salonNameError = 'Vul een salonnaam zonder emoji’s of ongebruikelijke tekens in. Letters met accenten en tekens zoals & en - mogen.'

export function isSalonName(value: unknown, maxLength = 100): value is string {
  return isStructuredName(value, maxLength, /^[\p{L}\p{M}\p{Nd} .'’&()\-–]+$/u)
}

export function isServiceName(value: unknown): value is string {
  return isStructuredName(value, 100, /^[\p{L}\p{M}\p{Nd} .'’&()/+:,\-–]+$/u)
}

export function isStreetAddress(value: unknown): value is string {
  return typeof value === 'string' && (value === '' ||
    isStructuredName(value, 180, /^[\p{L}\p{M}\p{Nd} .'’&()/#,\-–]+$/u))
}

export function isCompanyRegistration(value: string, country: string) {
  return value === '' || (country === 'NL' ? /^[0-9]{8}$/.test(value) && value !== '00000000'
    : value.length <= 32 && /[0-9]/.test(value) && /^[a-z0-9][a-z0-9 .\/-]*$/i.test(value))
}

export function isMoney(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 99_999.99 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.000001
}
