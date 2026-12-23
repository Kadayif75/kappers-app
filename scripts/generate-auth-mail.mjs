import { mkdir, writeFile } from 'node:fs/promises'
import { renderMailLayout } from '../lib/mailLayout.mjs'

const confirmationUrl = '{{ .ConfirmationURL }}'
const ignore = 'Heb je dit niet aangevraagd? Dan kun je deze e-mail negeren.'
const templates = {
  confirmation: {
    title: 'Bevestig je e-mailadres',
    description: 'Bevestig dit e-mailadres om je BARBR-account te activeren.',
    action: { label: 'E-mailadres bevestigen', href: confirmationUrl },
    footnote: ignore,
  },
  invite: {
    title: 'Je bent uitgenodigd voor BARBR',
    description: 'Accepteer de uitnodiging om je account te activeren.',
    action: { label: 'Uitnodiging accepteren', href: confirmationUrl },
    footnote: 'Deel deze persoonlijke uitnodiging met niemand.',
  },
  magic_link: {
    title: 'Inloggen bij BARBR',
    description: 'Gebruik deze eenmalige link om in te loggen op je BARBR-account.',
    action: { label: 'Inloggen', href: confirmationUrl },
    footnote: ignore,
  },
  recovery: {
    title: 'Kies een nieuw wachtwoord',
    description: 'We hebben een verzoek ontvangen om het wachtwoord van je BARBR-account opnieuw in te stellen.',
    action: { label: 'Wachtwoord wijzigen', href: confirmationUrl },
    footnote: ignore,
  },
  email_change: {
    title: 'Bevestig je e-mailwijziging',
    description: 'Er is een verzoek ingediend om het inlogadres van je BARBR-account te wijzigen.',
    details: [['Nieuw e-mailadres', '{{ .NewEmail }}']],
    action: { label: 'E-mailwijziging bevestigen', href: confirmationUrl },
    footnote: 'Heb je dit zelf aangevraagd? Volg dan de bevestigingsstappen in je mailboxen. Herken je dit verzoek niet, negeer dan deze e-mail.',
  },
  reauthentication: {
    title: 'Bevestig dat jij het bent',
    description: 'Vul deze code in bij BARBR om je identiteit te bevestigen.',
    code: { label: 'Beveiligingscode', value: '{{ .Token }}' },
    footnote: 'Deel deze code met niemand.',
  },
}

const folder = new URL('../supabase/templates/', import.meta.url)
await mkdir(folder, { recursive: true })
await Promise.all(Object.entries(templates).map(([name, message]) =>
  writeFile(new URL(`${name}.html`, folder), renderMailLayout(message) + '\n', 'utf8')
))
