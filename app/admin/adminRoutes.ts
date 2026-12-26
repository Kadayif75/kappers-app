import { pages, type Page } from './studioData'

export const adminRoutes: Record<Page, string> = {
  Overzicht: '/admin/dashboard', Agenda: '/admin/agenda', Kasboek: '/admin/kasboek',
  Team: '/admin/medewerkers', Behandelingen: '/admin/diensten', Schermen: '/admin/instellingen?tab=schermen',
  Reviews: '/admin/reviews', Inzichten: '/admin/inzichten', Openingstijden: '/admin/instellingen?tab=openingstijden',
  Instellingen: '/admin/instellingen', Locaties: '/admin/locaties', Klanten: '/admin/klanten',
  Betalingen: '/admin/betalingen', Marketing: '/admin/marketing', Boekingspagina: '/admin/boekingspagina',
}

export const demoSalonName = 'BARBR Demo'
export const demoHome = '/admin/demo'

export function demoHref(page: Page) {
  return page === 'Overzicht' ? demoHome : `${demoHome}/${page.toLowerCase()}`
}

export function demoPageForPath(path: string) {
  return pages.find(page => demoHref(page) === path)
}
