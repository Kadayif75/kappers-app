'use client'
import AccountMenu from './AccountMenu'
import type { BillingOverview } from './AccountBilling'
import styles from './barbr.module.css'
import Link from 'next/link'
import { usePathname, useSearchParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from "react";
import { groups, pages, type Page } from "./studioData";
import { Icon, pageIcons } from "./StudioUi";
import type { AccountPreferences } from '@/lib/accountPreferences'
import { setTheme } from '@/lib/theme'
import { subscribeToLiveToasts, type ToastMessage } from '@/components/LiveToast'
import { adminRoutes, demoHref, demoPageForPath, demoSalonName } from './adminRoutes'
import { hasSubscriptionAccess } from '@/lib/subscription'
import { useLanguage } from '@/components/LanguageProvider'
import { menuLanguage } from './menuLanguage'
import { SetupNotificationArea } from './SetupNotification'

type Group = keyof typeof groups;
type Menu = Group | "all" | "bell" | "workspace";
const entries = Object.entries(groups) as [Group, readonly Page[]][];
export default function AdminShell({
  children, salonName, needsSalon, accountName, email, signOut, billing, preferences, billingPortalEnabled, platformRole,
}: {
  children: ReactNode
  salonName: string
  needsSalon: boolean
  platformRole: boolean
  accountName: string
  email?: string
  signOut?: ReactNode
  billing: BillingOverview
  preferences: AccountPreferences
  billingPortalEnabled: boolean
}) {
  const { language, translate } = useLanguage()
  const { groups: labels, pages: pageLabels } = menuLanguage[language]
  const groupLabel = (group: Group) => translate(menuLanguage.nl.groups[group], labels[group])
  const pageLabel = (page: Page) => translate(menuLanguage.nl.pages[page], pageLabels[page])
  const pathname = usePathname()
  const tab = useSearchParams().get('tab')
  const activeHref = pathname === '/admin/instellingen' && (tab === 'schermen' || tab === 'openingstijden')
    ? `${pathname}?tab=${tab}` : pathname
  const demoPage = demoPageForPath(pathname)
  const subscribed = hasSubscriptionAccess(billing)
  const demoNavigation = Boolean(demoPage) || (needsSalon && !subscribed)
  const page = demoPage ?? pages.find(item => adminRoutes[item] === activeHref) ?? 'Overzicht'
  const workspaceName = demoPage ? demoSalonName : salonName
  function pageHref(item: Page) {
    if (item === 'Boekingspagina' && !needsSalon) return adminRoutes.Boekingspagina
    if (demoNavigation) return demoHref(item)
    if (!subscribed && !needsSalon && item === 'Overzicht') return '/admin/dashboard?eigen=1'
    return adminRoutes[item]
  }
  const router = useRouter()
  useEffect(() => {
    if (preferences.hasSavedTheme) setTheme(preferences.theme)
  }, [preferences.hasSavedTheme, preferences.theme])
  useEffect(() => {
    // Platformbeheer has its own navigation and data. Avoid warming every salon page while it loads.
    if (pathname === '/admin/platform' || pathname.startsWith('/admin/platform/')) return
    const timer = setTimeout(() => {
      for (const route of demoNavigation ? [demoHref('Overzicht')] : Object.values(adminRoutes)) {
        if (route !== pathname && !route.includes('?')) router.prefetch(route)
      }
    }, 900)
    return () => clearTimeout(timer)
  }, [router, pathname, demoNavigation])
  const [open, setOpen] = useState<Menu | null>(null);
  const [notifications, setNotifications] = useState<ToastMessage[]>([])
  const [setupNotifications, setSetupNotifications] = useState<HTMLDivElement | null>(null)
  const notificationsEnabled = !demoPage && !needsSalon && preferences.notifications
  useEffect(() => {
    if (!notificationsEnabled) return
    return subscribeToLiveToasts(message => setNotifications(previous => [message, ...previous].slice(0, 5)))
  }, [notificationsEnabled])
  const hover = useRef<Menu | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const [group, siblings] = entries.find(([, items]) => items.includes(page)) ?? entries[0];
  const close = useCallback(() => setOpen(null), [])
  const setupArea = useMemo(() => ({ element: setupNotifications, close }), [setupNotifications, close])
  const toggle = (menu: Menu) => {
    const alreadyHovered = hover.current === menu
    hover.current = null
    setOpen(current => current === menu && !alreadyHovered ? null : menu)
  }

  useEffect(() => {
    const dismiss = () => setOpen(null);
    const outside = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest('[data-shell-menu]')) dismiss()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      document.activeElement?.closest('[data-shell-menu]')?.querySelector<HTMLElement>('button[aria-expanded=true]')?.focus()
      dismiss()
    };
    window.addEventListener("hashchange", dismiss);
    window.addEventListener("keydown", escape);
    document.addEventListener('pointerdown', outside)
    return () => {
      clearTimeout(closeTimer.current)
      window.removeEventListener("hashchange", dismiss);
      window.removeEventListener("keydown", escape);
      document.removeEventListener('pointerdown', outside)
    };
  }, []);

  function onMenuEnter(event: PointerEvent<HTMLDivElement>) {
    const menu = event.currentTarget.dataset.shellMenu as Menu
    if (menu === 'all' || event.pointerType !== 'mouse') return
    clearTimeout(closeTimer.current)
    hover.current = menu
    setOpen(menu)
  }

  function onMenuLeave(event: PointerEvent<HTMLDivElement>) {
    const anchor = event.currentTarget
    const menu = anchor.dataset.shellMenu as Menu
    if (menu === 'all' || event.pointerType !== 'mouse') return
    if (hover.current === menu) hover.current = null
    closeTimer.current = setTimeout(() => {
      if (anchor.contains(document.activeElement) && document.activeElement?.matches(':focus-visible')) return
      setOpen(current => current === menu ? null : current)
    }, 130)
  }

  function onMenuBlur(event: FocusEvent<HTMLDivElement>) {
    const menu = event.currentTarget.dataset.shellMenu as Menu
    if (!event.currentTarget.contains(event.relatedTarget) && hover.current !== menu) {
      setOpen(current => current === menu ? null : current)
    }
  }

  const menuEvents = { onPointerEnter: onMenuEnter, onPointerLeave: onMenuLeave, onBlur: onMenuBlur }

  function dropdown(menu: Menu, children: ReactNode, className = "") {
    return open === menu && <div className={`popover shell-menu ${className}`}>{children}</div>;
  }

  function pageLink(item: Page) {
    return (
      <Link
        key={item}
        className="menu-item"
        href={pageHref(item)}
        aria-current={item === page ? "page" : undefined}
        onClick={close}
      >
        <Icon name={pageIcons[item]} size={16} />
        {pageLabel(item)}
        {item === page && <span className="menu-current-marker" />}
      </Link>
    );
  }

  return (
    <div className={styles.shell}>
    <header className="site-header">
      <div className="topbar">
        <div className="brand-cluster">
          <Link href={pageHref('Overzicht')} className="wordmark" aria-label="BARBR overzicht" onClick={close}>
            BARBR
            <span />
          </Link>
          <div className="header-workspace popover-anchor" data-shell-menu="workspace" {...menuEvents}>
            <button
              className="workspace-button"
              aria-label={`Werkruimte ${workspaceName}`}
              aria-expanded={open === "workspace"}
              onClick={() => toggle("workspace")}
            >
              <Icon name="shop" size={15} /> <span className="workspace-name">{workspaceName}</span> <Icon name="down" size={12} />
            </button>
            {dropdown(
              "workspace",
              <>
                <p className="menu-label">Werkruimte</p>
                <button className="menu-item" onClick={close}>
                  <Icon name="check" size={16} /> <span className="workspace-name">{workspaceName}</span>
                </button>
                <Link className="menu-item" href="/admin/locaties" onClick={close}>
                  <Icon name="shop" size={16} /> Bekijk locaties
                </Link>
              </>,
              "left-menu",
            )}
          </div>
        </div>
        <nav className="header-nav" aria-label="Hoofdnavigatie">
          {entries.map(([section, items]) => (
            <div key={section} className="popover-anchor" data-shell-menu={section} {...menuEvents}>
              <button
                className="nav-group-trigger"
                data-current={section === group}
                aria-expanded={open === section}
                onClick={() => toggle(section)}
              >
                {groupLabel(section)} <Icon name="down" size={13} />
              </button>
              {dropdown(
                section,
                <>
                  <p className="menu-label">{groupLabel(section)}</p>
                  {items.map(pageLink)}
                </>,
                "left-menu",
              )}
            </div>
          ))}
        </nav>
        <div className="topbar-actions">
          <div className="mobile-navigation popover-anchor" data-shell-menu="all" {...menuEvents}>
            <button
              className="icon-button"
              aria-label="Hoofdnavigatie"
              aria-expanded={open === "all"}
              onClick={() => toggle("all")}
            >
              <Icon name={open === "all" ? "close" : "menu"} size={19} />
            </button>
            {dropdown(
              "all",
              <nav className="mobile-nav-grid" aria-label="Hoofdnavigatie mobiel">
                {entries.map(([section, items]) => (
                  <div className="mobile-nav-section" key={section}>
                    <p className="menu-label">{groupLabel(section)}</p>
                    {items.map(pageLink)}
                  </div>
                ))}
              </nav>,
              "mobile-nav-menu",
            )}
          </div>
          <div className="popover-anchor header-notification" data-shell-menu="bell" onBlur={onMenuBlur}>
            <button
              className="icon-button notification-button"
              aria-label={translate('Meldingen')}
              aria-expanded={open === "bell"}
              aria-controls="header-notifications"
              onClick={() => toggle("bell")}
            >
              <Icon name="bell" size={19} />
            </button>
            <div className="popover shell-menu notifications-menu" id="header-notifications" hidden={open !== 'bell'}>
              <div className="notifications-menu-content">
                <p className="menu-label">{translate('Meldingen')}</p>
                <div ref={setSetupNotifications} />
                {notificationsEnabled && notifications.length ? (
                  <ul className="notification-list">
                    {notifications.map(message => <li className="notification-content" key={message.id}>
                      <span className="stacked-text">
                        <strong>{message.title}</strong>
                        {message.description && <small>{message.description}</small>}
                      </span>
                    </li>)}
                  </ul>
                ) : <p className="notification-content notification-empty">
                  {notificationsEnabled ? 'Nog geen meldingen in dit tabblad.' : 'Meldingen staan uit.'}
                </p>}
                <Link href={pageHref('Agenda')} className="menu-item" onClick={close}>
                  Bekijk agenda <Icon name="arrow" size={15} />
                </Link>
              </div>
            </div>
          </div>
          <AccountMenu name={accountName} email={email} billing={billing} preferences={preferences}
            billingPortalEnabled={billingPortalEnabled} platformRole={platformRole} needsSalon={needsSalon} signOut={signOut} onNavigate={close} />
        </div>
      </div>
      {!subscribed && (
        <aside className="subscription-banner" aria-label={translate(demoPage ? 'Demomodus' : 'Abonnementsstatus')}>
          <div className="subscription-banner-inner">
            <div className="subscription-banner-message">
              <strong>{translate(demoPage ? 'Demomodus' : 'Geen actief abonnement')}</strong>
              <p>{translate(demoPage ? 'Je bekijkt fictieve data. Koppel je salon en activeer een abonnement om zelf aan de slag te gaan.'
                : 'Je kunt BARBR intussen verkennen met fictieve data.')}</p>
            </div>
            <div className="subscription-banner-actions">
              {!needsSalon && demoPage && <Link className="button button-outline" href="/admin/dashboard?eigen=1">{translate('Naar eigen salon')}</Link>}
              {!demoPage && <Link className="button button-outline" href={demoHref('Overzicht')}>{translate('Bekijk demo')}</Link>}
              {needsSalon && <Link className="button button-outline" href="/admin/locaties">{translate('Salon koppelen')}</Link>}
              <Link className="button button-primary" href="/admin/abonnement">{translate('Abonnement bekijken')}</Link>
            </div>
          </div>
        </aside>
      )}
      {page !== "Overzicht" && (
        <nav className="section-nav" aria-label={groupLabel(group)}>
          <div className="section-nav-inner">
            <span>{groupLabel(group)}</span>
            {siblings.map((item) => (
              <Link
                key={item}
                href={pageHref(item)}
                aria-current={item === page ? "page" : undefined}
                onClick={close}
              >
                {pageLabel(item)}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
    <div className="main-content" key={pathname}>
      {['Team','Behandelingen','Agenda','Instellingen','Schermen','Openingstijden'].includes(page) &&
        <div className="page-heading"><h1>{pageLabel(page)}</h1></div>}
      <SetupNotificationArea value={setupArea}>{children}</SetupNotificationArea>
    </div>
    </div>
  );
}
