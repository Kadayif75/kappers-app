import 'server-only'
import { isLocalTest } from './localTest'

export function platformAvailable() {
  return isLocalTest() || (process.env.NODE_ENV === 'production' && process.env.VERCEL_ENV === 'production')
}
