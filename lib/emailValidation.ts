import 'server-only'
import { Resolver } from 'node:dns/promises'
import disposableEmailDomains from 'disposable-email-domains/index.json'

const disposableDomains = new Set(disposableEmailDomains)

export function isEmail(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 254) return false
  const [local, domain, extra] = value.split('@')
  return extra === undefined && Boolean(domain) && local.length > 0 && local.length <= 64 &&
    /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i.test(local) && !/^\.|\.\.|\.$/.test(local) &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain)
}

export function isContactEmail(email: unknown): email is string {
  if (!isEmail(email)) return false
  const labels = email.split('@')[1].toLowerCase().split('.')
  return !labels.some((_, index) => disposableDomains.has(labels.slice(index).join('.')))
}

export async function canReceiveEmail(email: string) {
  if (!isContactEmail(email)) return false
  if (process.env.NEXT_PUBLIC_SUPABASE_URL === 'http://127.0.0.1:54321') return true

  const domain = email.split('@')[1].toLowerCase()
  const resolver = new Resolver({ timeout: 1500, tries: 1 })
  try {
    const records = await resolver.resolveMx(domain)
    if (records.length) return records.some(record => Boolean(record.exchange && record.exchange !== '.'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENODATA') return false
  }
  // Some mail domains accept delivery at their address record without publishing an MX.
  return Promise.any([resolver.resolve4(domain), resolver.resolve6(domain)]).then(records => records.length > 0, () => false)
}
