import { ArrowUpRight, Check, ChevronRight, Circle } from 'lucide-react'
import Link from 'next/link'
import { Translated } from '@/components/LanguageProvider'
import { createAdminClient } from '@/lib/supabase/admin'
import { readBookingReadiness } from '@/lib/supabase/bookingReadiness'
import { management } from '@/lib/supabase/management'
import SetupNotification from '../SetupNotification'
import styles from './bookingChecklist.module.css'

type Step = { label: string; done: boolean; href?: string; hint?: string }
type Readiness = Awaited<ReturnType<typeof readBookingReadiness>>
type BookingStatus = {
  platform_archived_at: string | null
  kapper_salon_settings: { booking_enabled: boolean; platform_booking_paused: boolean; requires_subscription: boolean } | null
}

function lastStep(slug: string, readiness: Readiness, status: BookingStatus | null): Step {
  const label = 'Boekingslink klaar'
  const settings = status?.kapper_salon_settings
  if (status?.platform_archived_at) return { label, done: false, hint: 'Deze vestiging is gearchiveerd.' }
  if (settings?.platform_booking_paused) return { label, done: false, hint: 'Platformbeheer heeft online boeken gepauzeerd.' }
  if (settings?.booking_enabled === false) return { label, done: false, href: '/admin/instellingen', hint: 'Zet online boeken aan in Bedrijfsregels.' }
  if (!readiness.bookable) {
    if (settings?.requires_subscription) return { label, done: false, href: '/admin/abonnement', hint: 'Activeer je abonnement om online te boeken.' }
    return { label, done: false, href: '/admin/boekingspagina', hint: 'Online boeken is tijdelijk niet beschikbaar.' }
  }
  if (status && readiness.first) return { label, done: true, href: `/${encodeURIComponent(slug)}` }

  if (readiness.publicTeam && readiness.activeServices && !readiness.linkedEmployees) {
    return { label, done: false, href: '/admin/diensten', hint: 'Koppel een zichtbare medewerker aan een actieve behandeling.' }
  }
  if (readiness.availabilityChecked) {
    return { label, done: false, href: '/admin/instellingen?tab=openingstijden', hint: 'Geen vrije tijden in de komende 14 dagen. Controleer het rooster.' }
  }
  return { label, done: false, href: '/admin/boekingspagina' }
}

export default async function BookingChecklist() {
  const { salon, ownedSalonIds } = await management()
  if (salon && !ownedSalonIds.includes(salon.id)) return null

  const steps: Step[] = [{ label: 'Salon gekoppeld', done: Boolean(salon), href: '/admin/locaties' }]
  if (!salon) {
    steps.push(
      { label: 'Actieve behandeling toegevoegd', done: false },
      { label: 'Medewerker online zichtbaar', done: false },
      { label: 'Openingstijden beschikbaar', done: false },
      { label: 'Boekingslink klaar', done: false },
    )
  } else {
    try {
      const db = createAdminClient()
      const [readiness, status] = await Promise.all([
        readBookingReadiness(db, salon.id, true),
        db.from('salons').select('platform_archived_at,kapper_salon_settings(booking_enabled,platform_booking_paused,requires_subscription)')
          .eq('id', salon.id).maybeSingle<BookingStatus>().throwOnError(),
      ])
      steps.push(
        { label: 'Actieve behandeling toegevoegd', done: readiness.activeServices > 0, href: '/admin/diensten' },
        { label: 'Medewerker online zichtbaar', done: readiness.publicTeam > 0, href: '/admin/medewerkers' },
        { label: 'Openingstijden beschikbaar', done: Boolean(readiness.settings?.opening_hours.some(day =>
          day.open && day.slots.some(slot => slot.start < slot.end))), href: '/admin/instellingen?tab=openingstijden' },
        lastStep(salon.slug, readiness, status.data),
      )
    } catch {
      return <ChecklistNotification steps={steps} unavailable />
    }
  }
  return <ChecklistNotification steps={steps} />
}

function ChecklistNotification({ steps, unavailable = false }: { steps: Step[]; unavailable?: boolean }) {
  const completed = steps.filter(step => step.done).length
  return (
    <SetupNotification><section className={styles.checklist} aria-labelledby="setup-checklist-title"
      data-setup-pending={!unavailable && completed < steps.length ? '' : undefined}>
      <header className={styles.header}>
        <h2 id="setup-checklist-title"><Translated value="Startchecklist" /></h2>
        {!unavailable && <span className={styles.count}>{completed}/{steps.length}</span>}
      </header>
      {!unavailable && <div className={styles.progress} aria-hidden="true">
        {steps.map(({ label }, index) => <span key={label} data-completed={index < completed} />)}
      </div>}
      <ul className={styles.steps}>
        {steps.map(({ label, done, href, hint }) => {
          const Status = done ? Check : Circle
          const text = <><span className="sr-only"><Translated value={done ? 'Afgerond:' : 'Open:'} /> </span><Translated value={label} /></>
          return <li key={label} className={styles.step}>
            <Status size={14} className={done ? styles.complete : styles.incomplete} aria-hidden="true" />
            <div>
              {href && !done ? <Link href={href} prefetch={false}>{text}<ChevronRight size={13} aria-hidden="true" /></Link> : text}
              {hint && <p><Translated value={hint} /></p>}
              {done && href && !href.startsWith('/admin/') && <Link href={href} prefetch={false} target="_blank" rel="noopener noreferrer" className={styles.bookingLink}>
                <Translated value="Open boekingspagina" /><ArrowUpRight size={13} aria-hidden="true" />
              </Link>}
            </div>
          </li>
        })}
      </ul>
      {steps[0]?.done && <div className={styles.footer}><Link href="/admin/agenda/importeren" prefetch={false}>
        <Translated value="Afspraken importeren" /><ChevronRight size={13} aria-hidden="true" />
      </Link></div>}
      {unavailable && <p role="status" className={styles.message}><Translated value="De voortgang kon niet worden gecontroleerd. Vernieuw de pagina om opnieuw te proberen." /></p>}
    </section></SetupNotification>
  )
}
