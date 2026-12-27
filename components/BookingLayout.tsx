'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { bookingCopy } from '@/lib/bookingCopy'
import { LanguageSelect, useLanguage } from './LanguageProvider'
import styles from './booking.module.css'

export default function BookingLayout({ children, login = false, embedded = false }: {
  children: ReactNode; login?: boolean; embedded?: boolean
}) {
  const { language } = useLanguage()
  return (
    <div className={styles.page} data-embedded={embedded || undefined}>
      {!embedded && <header className={styles.bar}>
        <Link href="/" className={styles.brand} aria-label="BARBR salons">BARBR</Link>
        <div className={styles.barActions}>
          <LanguageSelect />
          {login && <Link href="/login">{bookingCopy[language].login}</Link>}
        </div>
      </header>}
      <main className={styles.content}>
        {embedded && <div className={styles.embedLanguage}><LanguageSelect /></div>}
        {children}
      </main>
    </div>
  )
}
