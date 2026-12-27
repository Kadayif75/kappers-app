'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowUpRight, ChevronsUpDown, CreditCard, Globe, LayoutDashboard, Palette, Settings2, ShieldCheck, Store, UserRound, X } from 'lucide-react'
import type { AccountPreferences } from '@/lib/accountPreferences'
import { profilePhotoUrl } from '@/lib/profilePhoto'
import { AppearanceForm, PreferencesForm, ProfileForms, SecurityForms } from './AccountForms'
import AccountBilling, { type BillingOverview } from './AccountBilling'
import ProfilePhoto, { AccountAvatar } from './ProfilePhoto'
import styles from './barbr.module.css'
import { LanguageSelect, useLanguage, useLocalizedCopy } from '@/components/LanguageProvider'
import { accountLanguage } from './menuLanguage'

const sections = [
  { id: 'account', icon: UserRound },
  { id: 'security', icon: ShieldCheck },
  { id: 'subscription', icon: CreditCard },
  { id: 'appearance', icon: Palette },
  { id: 'preferences', icon: Settings2 },
  { id: 'language', icon: Globe },
] as const
type Section = (typeof sections)[number]['id']

export default function AccountMenu({ name, email, billing, preferences, billingPortalEnabled, platformRole, needsSalon, signOut, onNavigate }: {
  name: string
  email?: string
  billing: BillingOverview
  preferences: AccountPreferences
  billingPortalEnabled: boolean
  platformRole: boolean
  needsSalon: boolean
  signOut?: ReactNode
  onNavigate: () => void
}) {
  const { error: languageError } = useLanguage()
  const copy = useLocalizedCopy(accountLanguage)
  const details = useRef<HTMLDetailsElement>(null)
  const trigger = useRef<HTMLElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const hoverOpened = useRef(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [section, setSection] = useState<Section>('account')
  const [open, setOpen] = useState(false)
  const titleId = useId()
  const [avatar, setAvatar] = useState<string | null>(profilePhotoUrl)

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
          <AccountAvatar key={avatar} src={avatar} name={name} />
          <strong className={styles.accountText}>{name}</strong>
          <ChevronsUpDown size={14} className={styles.accountChevron} aria-hidden="true" />
        </summary>
        <div className={styles.accountMenu}>
          <div className={styles.accountMenuIdentity}>
            <strong>{name}</strong>
            {email && <span>{email}</span>}
          </div>
          {sections.map(({ id, icon: Icon }) => (
            <button type="button" key={id} className={styles.accountItem} onClick={() => openSection(id)}>
              <Icon size={16} aria-hidden="true" /> {copy[id]}
            </button>
          ))}
          {needsSalon && <Link href="/admin/locaties" className={styles.accountItem} onClick={navigate}>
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
          <h2 id={titleId}>{copy.heading}</h2>
          <button type="button" className={styles.iconButton} aria-label={copy.close} onClick={() => dialog.current?.close()}><X size={17} /></button>
        </div>
        <div className={styles.accountDialogBody}>
          <nav aria-label="Accountonderdelen" className={styles.accountDialogNav}>
            {sections.map(({ id, icon: Icon }) => (
              <button type="button" key={id} className={styles.accountItem} aria-current={section === id ? 'true' : undefined}
                onClick={() => setSection(id)}>
                <Icon size={16} aria-hidden="true" /> {copy[id]}
              </button>
            ))}
          </nav>
          <section key={section} tabIndex={0} className={styles.accountDialogContent} aria-labelledby={`${titleId}-section`}>
            <h3 id={`${titleId}-section`} className={styles.accountSectionTitle}>{copy[section]}</h3>
            {open && section === 'language' && <div className={styles.accountSettingRow}>
              <p>{copy.help}</p>
              <LanguageSelect />
              {languageError && <p role="alert">{languageError}</p>}
            </div>}
            {open && section === 'account' && (
              <>
                <ProfilePhoto name={name} onChange={setAvatar} />
                <ProfileForms name={name} email={email} />
                <Link className={styles.accountLink} href={needsSalon ? '/admin/locaties' : '/admin/dashboard?weergave=widgets'} onClick={navigate}>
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
