'use client'

import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { bookingCopy } from '@/lib/bookingCopy'
import { embedOrigin } from '@/lib/embedPolicy'
import { defaultWidgetAppearance, readHostAppearance, widgetStyle, type WidgetAppearance } from '@/lib/widgetAppearance'
import { LanguageSelect, useLocalizedCopy } from './LanguageProvider'
import styles from './booking.module.css'

export default function BookingLayout({ children, login = false, embedded = false, appearance }: {
  children: ReactNode; login?: boolean; embedded?: boolean; appearance?: WidgetAppearance | null
}) {
  const copy = useLocalizedCopy(bookingCopy)
  const [host, setHost] = useState<ReturnType<typeof readHostAppearance>>(null)
  const followWebsite = embedded && (appearance?.mode ?? 'website') === 'website'

  useEffect(() => {
    if (!followWebsite || window.parent === window) return
    function receive(event: MessageEvent) {
      if (event.source !== window.parent || !embedOrigin(event.origin, process.env.NODE_ENV === 'development')) return
      const theme = readHostAppearance(event.data)
      if (theme) setHost(theme)
    }
    window.addEventListener('message', receive)
    // The ready signal contains no data about the session or salon.
    window.parent.postMessage({ type: 'barbr:widget:ready' }, '*')
    return () => window.removeEventListener('message', receive)
  }, [followWebsite])

  const theme = embedded && (appearance || host) ? appearance ?? defaultWidgetAppearance : null
  return (
    <div className={styles.page} data-embedded={embedded || undefined} data-widget-theme={theme ? '' : undefined}
      data-widget-transparent={theme?.transparent || undefined} style={theme ? widgetStyle(theme, host) : undefined}>
      {!embedded && <header className={styles.bar}>
        <Link href="/" className={styles.brand} aria-label="BARBR salons">BARBR</Link>
        <div className={styles.barActions}>
          <LanguageSelect />
          {login && <Link href="/login">{copy.login}</Link>}
        </div>
      </header>}
      <main className={styles.content}>
        {embedded && <div className={styles.embedLanguage}><LanguageSelect /></div>}
        {children}
      </main>
    </div>
  )
}
