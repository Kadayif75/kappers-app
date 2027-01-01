import { Translated } from '@/components/LanguageProvider'
import Link from 'next/link'
import { ArrowRight, Store } from 'lucide-react'
import { Suspense } from 'react'
import BookingChecklist from './dashboard/BookingChecklist'
import shell from './barbr.module.css'
import styles from './setup.module.css'

export default function SetupOptions({ welcome = false }: { welcome?: boolean }) {
  return (
    <main className={`${shell.overview} ${styles.content}`}>
      <header className={`${styles.heading} ${styles.setupHeading}`}>
        <div>
          <h1>{welcome ? 'Welkom bij BARBR' : 'Overzicht'}</h1>
          <p>{welcome ? 'Je account is klaar. Richt je salon nu in of ga direct naar je overzicht.'
            : 'Richt je salon in wanneer je klaar bent om te beginnen.'}</p>
        </div>
        <Suspense><BookingChecklist /></Suspense>
      </header>
      <div className={styles.options}>
        <Link href="/admin/locaties" className={styles.option}>
          <Store size={22} aria-hidden="true" />
          <div><h2><Translated value={"Salon instellen"} /></h2><p><Translated value={"Vul je salongegevens in om je eigen werkruimte klaar te zetten."} /></p></div>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
      {welcome && <Link href="/admin/dashboard" className={styles.skip}><Translated value={"Overslaan voor nu"} /></Link>}
    </main>
  )
}
