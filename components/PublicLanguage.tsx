import type { ReactNode } from 'react'
import { serverLanguage } from '@/lib/serverLanguage'
import { readLocale } from '@/lib/language'
import { LanguageProvider } from './LanguageProvider'

export default async function PublicLanguage({ children, hint }: { children: ReactNode; hint?: unknown }) {
  return <LanguageProvider initial={await serverLanguage(null, readLocale(hint))}>{children}</LanguageProvider>
}
