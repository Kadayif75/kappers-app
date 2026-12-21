import Link from 'next/link'
import { ArrowRight, CreditCard, Store } from 'lucide-react'
import shell from './barbr.module.css'
import styles from './setup.module.css'

export default function SetupOptions({ welcome = false }: { welcome?: boolean }) {
  return (
    <main className={`${shell.overview} ${styles.content}`}>
      <header className={styles.heading}>
        <h1>{welcome ? 'Welkom bij BARBR' : 'Overzicht'}</h1>
        <p>{welcome ? 'Je account is klaar. Hoe wil je beginnen?'
          : 'Koppel je salon wanneer je klaar bent om je agenda in te richten.'}</p>
      </header>
      <div className={styles.options}>
        <Link href="/admin/locaties" className={styles.option}>
          <Store size={22} aria-hidden="true" />
          <div><h2>Salon aanmelden</h2><p>Maak je salon aan en begin met de inrichting.</p></div>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link href={welcome ? '/admin/abonnement?start=1' : '/admin/abonnement'} className={styles.option}>
          <CreditCard size={22} aria-hidden="true" />
          <div><h2>Abonnement kiezen</h2><p>Bekijk de opties voor één of meerdere vestigingen.</p></div>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
      {welcome && <Link href="/admin/dashboard" className={styles.skip}>Overslaan voor nu</Link>}
    </main>
  )
}
