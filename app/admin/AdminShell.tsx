'use client'
import AccountMenu from './AccountMenu'
import styles from './barbr.module.css'
import Link from 'next/link'
import { usePathname, useSearchParams, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from "react";
import { groups, pages, type Page } from "./studioData";
import { Icon, pageIcons } from "./StudioUi";
import type { AccountPreferences } from '@/lib/accountPreferences'
import { setTheme } from '@/lib/theme'

type Group = keyof typeof groups;
type Menu = Group | "all" | "bell" | "new" | "workspace";
const entries = Object.entries(groups) as [Group, readonly Page[]][];
const labels: Record<Group, string> = {
  Dashboard: "Werkdag",
  Salon: "Salon",
  Online: "Online",
  Overig: "Beheer",
};
const routes: Partial<Record<Page, string>> = {
  Overzicht: '/admin/dashboard', Agenda: '/admin/agenda', Kasboek: '/admin/kasboek',
  Team: '/admin/medewerkers', Behandelingen: '/admin/diensten', Schermen: '/admin/instellingen?tab=schermen',
  Reviews: '/admin/reviews', Inzichten: '/admin/inzichten', Openingstijden: '/admin/instellingen?tab=openingstijden',
  Instellingen: '/admin/instellingen', Locaties: '/admin/locaties', Klanten: '/admin/klanten',
  Betalingen: '/admin/betalingen', Marketing: '/admin/marketing', Boekingspagina: '/admin/boekingspagina',
}
export default function AdminShell({
  children, salonName, bookingUrl, accountName, email, signOut, billing, preferences, billingPortalEnabled, platformRole,
}: {
  children: ReactNode
  salonName: string
  bookingUrl?: string
  platformRole: boolean
  accountName: string
  email?: string
  signOut?: ReactNode
  billing: { plan: string | null; status: string | null; cycle: string | null } | null
  preferences: AccountPreferences
  billingPortalEnabled: boolean
}) {
  const pathname = usePathname()
  const tab = useSearchParams().get('tab')
  const activeHref = pathname === '/admin/instellingen' && (tab === 'schermen' || tab === 'openingstijden')
    ? `${pathname}?tab=${tab}` : pathname
  const page = pages.find(item => routes[item] === activeHref) ?? 'Overzicht'
  const router = useRouter()
  useEffect(() => {
    if (preferences.hasSavedTheme) setTheme(preferences.theme)
  }, [preferences.hasSavedTheme, preferences.theme])
  useEffect(() => {
    const timer = setTimeout(() => {
      for (const route of Object.values(routes)) {
        if (route !== pathname && !route.includes('?')) router.prefetch(route)
      }
    }, 900)
    return () => clearTimeout(timer)
  }, [router, pathname])
  const [open, setOpen] = useState<Menu | null>(null);

  const [group, siblings] = entries.find(([, items]) => items.includes(page)) ?? entries[0];
  const close = () => setOpen(null);
  const toggle = (menu: Menu) => setOpen((current) => (current === menu ? null : menu));

  useEffect(() => {
    const dismiss = () => setOpen(null);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("hashchange", dismiss);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("hashchange", dismiss);
      window.removeEventListener("keydown", escape);
    };
  }, []);

  function dropdown(menu: Menu, children: ReactNode, className = "") {
    return open === menu && <div className={`popover shell-menu ${className}`}>{children}</div>;
  }

  function pageLink(item: Page) {
    return (
      <Link
        key={item}
        className="menu-item"
        href={routes[item] ?? '/admin/dashboard'}
        aria-current={item === page ? "page" : undefined}
        onClick={close}
      >
        <Icon name={pageIcons[item]} size={16} />
        {item}
        {item === page && <span className="menu-current-marker" />}
      </Link>
    );
  }

  return (
    <div className={styles.shell}>
    <header className="site-header">
      {open && <button className="popover-dismiss" aria-label="Sluit menu" onClick={close} />}
      <div className="topbar">
        <div className="brand-cluster">
          <Link href="/admin/dashboard" className="wordmark" aria-label="BARBR overzicht" onClick={close}>
            BARBR
            <span />
          </Link>
          <div className="header-workspace popover-anchor">
            <button
              className="workspace-button"
              aria-label={`Werkruimte ${salonName}`}
              aria-expanded={open === "workspace"}
              onClick={() => toggle("workspace")}
            >
              <Icon name="shop" size={15} /> {salonName} <Icon name="down" size={12} />
            </button>
            {dropdown(
              "workspace",
              <>
                <p className="menu-label">Werkruimte</p>
                <button className="menu-item" onClick={close}>
                  <Icon name="check" size={16} /> {salonName}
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
            <div key={section} className="popover-anchor">
              <button
                className="nav-group-trigger"
                data-current={section === group}
                aria-expanded={open === section}
                onClick={() => toggle(section)}
              >
                {labels[section]} <Icon name="down" size={13} />
              </button>
              {dropdown(
                section,
                <>
                  <p className="menu-label">{labels[section]}</p>
                  {items.map(pageLink)}
                </>,
                "left-menu",
              )}
            </div>
          ))}
        </nav>
        <div className="topbar-actions">
          <div className="mobile-navigation popover-anchor">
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
                  <div key={section}>
                    <p className="menu-label">{labels[section]}</p>
                    {items.map(pageLink)}
                  </div>
                ))}
              </nav>,
              "mobile-nav-menu",
            )}
          </div>
          <div className="popover-anchor header-notification">
            <button
              className="icon-button notification-button"
              aria-label="Meldingen"
              aria-expanded={open === "bell"}
              onClick={() => {
                toggle("bell");

              }}
            >
              <Icon name="bell" size={19} />

            </button>
            {dropdown(
              "bell",
              <>
                <p className="menu-label">Meldingen</p>
                <div className="notification-content">
                  <span className="panel-icon">
                    <Icon name="calendar" size={16} />
                  </span>
                  <span className="stacked-text">
                    <strong>Afspraken</strong>
                    <small>Nieuwe afspraken verschijnen als melding.</small>
                  </span>
                </div>
                <Link href="/admin/agenda" className="menu-item" onClick={close}>
                  Bekijk agenda <Icon name="arrow" size={15} />
                </Link>
              </>,
            )}
          </div>
          <div className="popover-anchor">
            <button
              className="button button-primary new-button"
              aria-expanded={open === "new"}
              onClick={() => toggle("new")}
            >
              <Icon name="plus" size={17} /> Nieuw
            </button>
            {dropdown(
              "new",
              <>
                <p className="menu-label">Snel toevoegen</p>
                <Link className="menu-item" href="/admin/agenda" onClick={close}>Agenda openen</Link>
                {bookingUrl && <Link className="menu-item" href={bookingUrl} onClick={close}>Afspraak boeken</Link>}
                <Link className="menu-item" href="/admin/diensten" onClick={close}>Behandelingen beheren</Link>
                <Link className="menu-item" href="/admin/medewerkers" onClick={close}>Team beheren</Link>
              </>,
            )}
          </div>
          <AccountMenu name={accountName} email={email} billing={billing} preferences={preferences}
            billingPortalEnabled={billingPortalEnabled} platformRole={platformRole} needsSalon={!bookingUrl} signOut={signOut} onNavigate={close} />
        </div>
      </div>
      {page !== "Overzicht" && (
        <nav className="section-nav" aria-label={`Pagina’s in ${labels[group]}`}>
          <div className="section-nav-inner">
            <span>{labels[group]}</span>
            {siblings.map((item) => (
              <Link
                key={item}
                href={routes[item] ?? '/admin/dashboard'}
                aria-current={item === page ? "page" : undefined}
                onClick={close}
              >
                {item}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
    <div className="main-content" key={pathname}>
      {['Team','Behandelingen','Agenda','Instellingen','Schermen','Openingstijden'].includes(page) &&
        <div className="page-heading"><h1>{page}</h1></div>}
      {children}
    </div>
    </div>
  );
}
