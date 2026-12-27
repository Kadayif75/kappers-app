import type { Language } from '@/lib/language'
import type { Page, groups } from './studioData'

export const menuLanguage = {
  nl: {
    groups: { Dashboard: 'Werkdag', Salon: 'Salon', Online: 'Online', Overig: 'Beheer' },
    pages: { Overzicht: 'Overzicht', Agenda: 'Agenda', Team: 'Team', Behandelingen: 'Behandelingen', Schermen: 'Schermen',
      Reviews: 'Reviews', Inzichten: 'Inzichten', Openingstijden: 'Openingstijden', Instellingen: 'Instellingen', Locaties: 'Locaties',
      Klanten: 'Klanten', Betalingen: 'Betalingen', Marketing: 'Marketing', Boekingspagina: 'Boekingspagina', Kasboek: 'Kasboek' },
  },
  en: {
    groups: { Dashboard: 'Workday', Salon: 'Salon', Online: 'Online', Overig: 'Management' },
    pages: { Overzicht: 'Overview', Agenda: 'Calendar', Team: 'Team', Behandelingen: 'Services', Schermen: 'Displays',
      Reviews: 'Reviews', Inzichten: 'Insights', Openingstijden: 'Opening hours', Instellingen: 'Settings', Locaties: 'Locations',
      Klanten: 'Customers', Betalingen: 'Payments', Marketing: 'Marketing', Boekingspagina: 'Booking page', Kasboek: 'Cash book' },
  },
  fr: {
    groups: { Dashboard: 'Activité', Salon: 'Salon', Online: 'En ligne', Overig: 'Gestion' },
    pages: { Overzicht: 'Vue d’ensemble', Agenda: 'Agenda', Team: 'Équipe', Behandelingen: 'Prestations', Schermen: 'Écrans',
      Reviews: 'Avis', Inzichten: 'Statistiques', Openingstijden: 'Horaires', Instellingen: 'Paramètres', Locaties: 'Établissements',
      Klanten: 'Clients', Betalingen: 'Paiements', Marketing: 'Marketing', Boekingspagina: 'Page de réservation', Kasboek: 'Journal de caisse' },
  },
  de: {
    groups: { Dashboard: 'Arbeitstag', Salon: 'Salon', Online: 'Online', Overig: 'Verwaltung' },
    pages: { Overzicht: 'Übersicht', Agenda: 'Kalender', Team: 'Team', Behandelingen: 'Leistungen', Schermen: 'Anzeigen',
      Reviews: 'Bewertungen', Inzichten: 'Auswertungen', Openingstijden: 'Öffnungszeiten', Instellingen: 'Einstellungen', Locaties: 'Standorte',
      Klanten: 'Kunden', Betalingen: 'Zahlungen', Marketing: 'Marketing', Boekingspagina: 'Buchungsseite', Kasboek: 'Kassenbuch' },
  },
} satisfies Record<Language, { groups: Record<keyof typeof groups, string>; pages: Record<Page, string> }>

export const accountLanguage = {
  nl: { account: 'Profiel', security: 'Beveiliging', subscription: 'Facturering', appearance: 'Weergave',
    preferences: 'Voorkeuren', language: 'Taal', heading: 'Mijn account', close: 'Sluiten', logout: 'Uitloggen',
    help: 'Je taalvoorkeur wordt opgeslagen bij je account.' },
  en: { account: 'Profile', security: 'Security', subscription: 'Billing', appearance: 'Appearance',
    preferences: 'Preferences', language: 'Language', heading: 'My account', close: 'Close', logout: 'Sign out',
    help: 'Your language preference is saved to your account.' },
  fr: { account: 'Profil', security: 'Sécurité', subscription: 'Facturation', appearance: 'Apparence',
    preferences: 'Préférences', language: 'Langue', heading: 'Mon compte', close: 'Fermer', logout: 'Se déconnecter',
    help: 'Votre préférence de langue est enregistrée dans votre compte.' },
  de: { account: 'Profil', security: 'Sicherheit', subscription: 'Abrechnung', appearance: 'Darstellung',
    preferences: 'Einstellungen', language: 'Sprache', heading: 'Mein Konto', close: 'Schließen', logout: 'Abmelden',
    help: 'Ihre Spracheinstellung wird im Konto gespeichert.' },
} as const
