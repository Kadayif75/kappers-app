export function isPlainText(value: unknown, maxLength: number, multiline = false): value is string {
  if (typeof value !== 'string' || value.length > maxLength) return false
  const text = multiline ? value.replace(/[\n\r\t]/g, '') : value
  return !/\p{Cc}/u.test(text)
}

export function isName(value: unknown, maxLength = 150): value is string {
  return isPlainText(value, maxLength) && /\p{L}/u.test(value) && !/[<>]/.test(value)
}

export function isMoney(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 99_999.99 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.000001
}
