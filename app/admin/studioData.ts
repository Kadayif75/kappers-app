export const groups = {
  Dashboard: ["Overzicht", "Agenda"],
  Salon: ["Betalingen", "Kasboek", "Klanten", "Behandelingen", "Team", "Schermen"],
  Online: ["Boekingspagina", "Marketing", "Reviews", "Inzichten"],
  Overig: ["Openingstijden", "Instellingen", "Locaties"],
} as const;

export type Page = (typeof groups)[keyof typeof groups][number];
export const pages = Object.values(groups).flat();
export const slug = (page: Page) => page.toLowerCase();

export const atDate = (key: string) => new Date(`${key}T12:00:00`);
export const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const formatDate = (key: string, locale = 'nl-NL') =>
  new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(atDate(key));
export const euro = (amount: number, locale = 'nl-NL') =>
  new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(amount);
