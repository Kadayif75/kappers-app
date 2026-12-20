export const sections = {
  bedrijfsregels: 'Bedrijfsregels',
  openingstijden: 'Openingstijden',
  sluiten: 'Tijdelijk sluiten',
  'google-agenda': 'Google Agenda',
  schermen: 'Wachtrij schermen',
  geluiden: 'Geluiden',
  email: 'E-mail notificaties',
  gevarenzone: 'Gevarenzone',
} as const

export type Section = keyof typeof sections

export function settingsSection(value: string | string[] | null | undefined): Section {
  return typeof value === 'string' && Object.hasOwn(sections, value) ? value as Section : 'bedrijfsregels'
}
