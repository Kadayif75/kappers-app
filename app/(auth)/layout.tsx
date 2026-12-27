import type { ReactNode } from 'react'
import PublicLanguage from '@/components/PublicLanguage'

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <PublicLanguage>{children}</PublicLanguage>
}
