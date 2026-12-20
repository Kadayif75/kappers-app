import 'server-only'
import { mailConfig } from '../mail'

export const usesEmailLink = () => !mailConfig()
export function validSalonSlug(slug: string) {
  return slug.length <= 100 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) &&
    !['login', 'register', 'admin', 'api', 'employee', 'invite', 'cancel-booking', 'account-bevestigen'].includes(slug) && !slug.endsWith('-preview')
}
