import Link from 'next/link'
import type { ReactNode } from 'react'
import styles from './booking.module.css'

export default function BookingLayout({ children, login = false, embedded = false }: {
  children: ReactNode; login?: boolean; embedded?: boolean
}) {
  return (
    <div className={styles.page} data-embedded={embedded || undefined}>
      {!embedded && <header className={styles.bar}>
        <Link href="/" className={styles.brand} aria-label="BARBR salons">BARBR</Link>
        {login && <Link href="/login">Inloggen</Link>}
      </header>}
      <main className={styles.content}>{children}</main>
    </div>
  )
}
