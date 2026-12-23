'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowUpRight, ChevronsUpDown, CreditCard, LayoutDashboard, Palette, Settings2, ShieldCheck, Store, UserRound, X } from 'lucide-react'
import type { AccountPreferences } from '@/lib/accountPreferences'
import { AppearanceForm, PreferencesForm, ProfileForms, SecurityForms } from './AccountForms'
import AccountBilling from './AccountBilling'
import styles from './barbr.module.css'

const sections = [
  { id: 'account', label: 'Profiel', icon: UserRound },
  { id: 'security', label: 'Beveiliging', icon: ShieldCheck },
  { id: 'subscription', label: 'Facturering', icon: CreditCard },
  { id: 'appearance', label: 'Weergave', icon: Palette },
  { id: 'preferences', label: 'Voorkeuren', icon: Settings2 },
] as const
type Section = (typeof sections)[number]['id']

export default function AccountMenu({ name, email, billing, preferences, billingPortalEnabled, platformRole, needsSalon, signOut, onNavigate }: {
  name: string
  email?: string
  billing: { plan: string | null; status: string | null; cycle: string | null } | null
  preferences: AccountPreferences
  billingPortalEnabled: boolean
  platformRole: boolean
  needsSalon: boolean
  signOut?: ReactNode
  onNavigate: () => void
}) {
  const details = useRef<HTMLDetailsElement>(null)
  const trigger = useRef<HTMLElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const hoverOpened = useRef(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [section, setSection] = useState<Section>('account')
  const [open, setOpen] = useState(false)
  const titleId = useId()
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
  const sectionLabel = sections.find(item => item.id === section)?.label

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      const current = details.current
      if (current?.open && event.target instanceof Node && !current.contains(event.target)) current.open = false
    }

    document.addEventListener('pointerdown', dismiss)
    return () => {
      clearTimeout(closeTimer.current)
      document.removeEventListener('pointerdown', dismiss)
    }
  }, [])

  function openSection(next: typeof section) {
    setSection(next)
    setOpen(true)
    if (details.current) details.current.open = false
    dialog.current?.showModal()
  }

  function navigate() {
    if (details.current) details.current.open = false
    dialog.current?.close()
    onNavigate()
  }

  return (
    <>
      <details className={styles.account} ref={details}
        onPointerEnter={event => {
          if (event.pointerType !== 'mouse') return
          clearTimeout(closeTimer.current)
          if (event.currentTarget.open) return
          onNavigate()
          hoverOpened.current = true
          event.currentTarget.open = true
        }}
        onPointerLeave={event => {
          if (event.pointerType !== 'mouse') return
          const menu = event.currentTarget
          closeTimer.current = setTimeout(() => {
            if (menu.contains(document.activeElement) && document.activeElement?.matches(':focus-visible')) return
            menu.open = false
            hoverOpened.current = false
          }, 130)
        }}
        onKeyDown={event => {
          if (event.key !== 'Escape' || !event.currentTarget.open) return
          event.preventDefault()
          event.currentTarget.open = false
          trigger.current?.focus()
        }}
        onBlur={event => {
          if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) {
            event.currentTarget.open = false
          }
        }}>
        <summary className={styles.accountSummary} aria-label={`Accountmenu van ${name}`} ref={trigger} onClick={event => {
          if (event.detail > 0 && hoverOpened.current && details.current?.open) event.preventDefault()
          hoverOpened.current = false
        }}>
          <span className={styles.avatar} aria-hidden="true">{initials}</span>
          <strong className={styles.accountText}>{name}</strong>
          <ChevronsUpDown size={14} className={styles.accountChevron} aria-hidden="true" />
        </summary>
        <div className={styles.accountMenu}>
          <div className={styles.accountMenuIdentity}>
            <strong>{name}</strong>
            {email && <span>{email}</span>}
          </div>
          {sections.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} className={styles.accountItem} onClick={() => openSection(id)}>
              <Icon size={16} aria-hidden="true" /> {label}
            </button>
          ))}
          {needsSalon && <Link href="/admin/abonnement?start=1" className={styles.accountItem} onClick={navigate}>
            <Store size={16} aria-hidden="true" /> Salon instellen
          </Link>}
          {platformRole && <Link href="/admin/platform" className={styles.accountItem} onClick={navigate}>
            <ShieldCheck size={16} aria-hidden="true" /> Platformbeheer
          </Link>}
          <hr />
          {signOut}
        </div>
      </details>
      <dialog className={styles.accountDialog} ref={dialog} aria-labelledby={titleId}
        onClose={() => {
          setOpen(false)
          trigger.current?.focus()
        }}>
        <div className={styles.accountDialogHeader}>
          <h2 id={titleId}>Mijn account</h2>
          <button type="button" className={styles.iconButton} aria-label="Sluiten" onClick={() => dialog.current?.close()}><X size={17} /></button>
        </div>
        <div className={styles.accountDialogBody}>
          <nav aria-label="Accountonderdelen" className={styles.accountDialogNav}>
            {sections.map(({ id, label, icon: Icon }) => (
              <button type="button" key={id} className={styles.accountItem} aria-current={section === id ? 'true' : undefined}
                onClick={() => setSection(id)}>
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            ))}
          </nav>
          <section key={section} tabIndex={0} className={styles.accountDialogContent} aria-labelledby={`${titleId}-section`}>
            <h3 id={`${titleId}-section`} className={styles.accountSectionTitle}>{sectionLabel}</h3>
            {open && section === 'account' && (
              <>
                <div className={styles.accountSettingRow}>
                  <span>Profielavatar</span>
                  <span className={styles.avatar} aria-hidden="true">{initials}</span>
                </div>
                <ProfileForms name={name} email={email} />
                <Link className={styles.accountLink} href={needsSalon ? '/admin/abonnement?start=1' : '/admin/dashboard?weergave=widgets'} onClick={navigate}>
                  {needsSalon ? <><Store size={17} aria-hidden="true" /> Salon instellen</>
                    : <><LayoutDashboard size={17} aria-hidden="true" /> Dashboard aanpassen</>}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </>
            )}
            {open && section === 'security' && <SecurityForms email={email} />}
            {open && section === 'appearance' && <AppearanceForm theme={preferences.theme} />}
            {open && section === 'preferences' && <PreferencesForm preferences={preferences} />}
            {open && section === 'subscription' && <AccountBilling billing={billing} portalEnabled={billingPortalEnabled} onPlans={navigate} />}
          </section>
        </div>
      </dialog>
    </>
  )
}
