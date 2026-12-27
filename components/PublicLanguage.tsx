import type { ReactNode } from 'react'
import { serverLanguage } from '@/lib/serverLanguage'
import { readLanguage } from '@/lib/language'
import { LanguageProvider } from './LanguageProvider'

export default async function PublicLanguage({ children, hint }: { children: ReactNode; hint?: unknown }) {
  return <LanguageProvider initial={await serverLanguage(null, readLanguage(hint))}>{children}</LanguageProvider>
}
