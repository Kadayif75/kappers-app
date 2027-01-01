export const importColumns = {
  customer: ['Naam klant', 'klant', 'naam', 'customer', 'customer_name', 'client', 'client name', 'subject'],
  email: ['E-mailadres', 'email', 'e-mail', 'customer_email', 'client email'],
  start: ['Startdatum of datum/tijd', 'datum', 'start', 'startdatum', 'start date', 'datetime', 'booking_time', 'begintijd'],
  time: ['Starttijd (aparte kolom)', 'tijd', 'starttijd', 'start time', 'van'],
  end: ['Einddatum/tijd of eindtijd', 'einde', 'eindtijd', 'end', 'end time', 'end datetime', 'tot'],
  duration: ['Duur in minuten', 'duur', 'duration', 'total_duration', 'minutes'],
  employee: ['Medewerker', 'employee', 'barber', 'staff', 'staff member'],
  service: ['Behandeling', 'service', 'treatment', 'service_names'],
  location: ['Vestiging in bronbestand', 'vestiging', 'salon', 'location', 'branch'],
  price: ['Prijs', 'bedrag', 'amount', 'price', 'total_price'],
  externalId: ['Afspraak-ID uit bron', 'id', 'afspraak-id', 'booking id', 'appointment id', 'external_id', 'uid'],
  notes: ['Opmerkingen', 'opmerking', 'notes', 'description', 'notitie'],
  status: ['Status', 'afspraakstatus', 'appointment status', 'booking status'],
} as const

export type CalendarImportField = keyof typeof importColumns
export type CalendarImportMapping = Partial<Record<CalendarImportField, number>>
export type ImportResult = 'ready' | 'duplicate' | 'conflict' | 'mapping' | 'invalid' | 'outside' | 'imported'
export type ImportPreviewRow = { row: number; customer: string; when: string; result: ImportResult; employee?: string; service?: string; problem?: string }

export function importColumnGuess(headers: readonly string[]): CalendarImportMapping {
  const clean = (value: string) => value.trim().toLowerCase().replace(/[_-]/g, ' ')
  const mapping: CalendarImportMapping = {}
  for (const [field, names] of Object.entries(importColumns)) {
    const index = headers.findIndex(header => names.some(name => clean(header) === clean(name)))
    if (index >= 0) mapping[field as CalendarImportField] = index
  }
  return mapping
}
