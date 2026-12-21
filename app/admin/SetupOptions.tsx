import Link from 'next/link'
import { ArrowRight, Store } from 'lucide-react'
import shell from './barbr.module.css'
import styles from './setup.module.css'

export default function SetupOptions({ welcome = false }: { welcome?: boolean }) {
  return (
    <main className={`${shell.overview} ${styles.content}`}>
      <header className={styles.heading}>
        <h1>{welcome ? 'Welkom bij BARBR' : 'Overzicht'}</h1>
        <p>{welcome ? 'Je account is klaar. Richt je salon nu in of ga direct naar je overzicht.'
          : 'Richt je salon in wanneer je klaar bent om te beginnen.'}</p>
      </header>
      <div className={styles.options}>
        <Link href="/admin/abonnement?start=1" className={styles.option}>
          <Store size={22} aria-hidden="true" />
          <div><h2>Salon instellen</h2><p>Vergelijk de pakketten voor je team en vul daarna je salongegevens in.</p></div>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
      {welcome && <Link href="/admin/dashboard" className={styles.skip}>Overslaan voor nu</Link>}
    </main>
  )
}
