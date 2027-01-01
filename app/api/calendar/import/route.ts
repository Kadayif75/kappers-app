import { createHash, randomBytes } from 'node:crypto'
import { calendarAccess } from '@/lib/calendar/access'
import { boundedBody } from '@/lib/calendar/boundedBody'
import { importColumns, importColumnGuess, type CalendarImportMapping, type ImportPreviewRow, type ImportResult } from '@/lib/calendar/importFields'
import { importFileLimit, readImportFile } from '@/lib/calendar/importFile'
import { calendarInstant, dayMs, validTimeZone } from '@/lib/calendar/time'
import { cancellationHash } from '@/lib/bookingCancellation'
import { isContactEmail } from '@/lib/emailValidation'
import { isId, isMoney, isName, isPlainText } from '@/lib/inputValidation'
import { createAdminClient } from '@/lib/supabase/admin'

export const maxDuration = 30
const headers = { 'Cache-Control': 'private, no-store' }
const reply = (value: object, status = 200) => Response.json(value, { status, headers })
const trimmed = (text: string) => text.trim().normalize('NFC')
const identity = (text: string) => trimmed(text).toLocaleLowerCase('nl-NL')

type Employee = { id: string; name: string; is_active: boolean }
type Service = { id: string; name: string; duration: number }
type Options = {
  columns: CalendarImportMapping; employees: Record<string, string>; services: Record<string, string>; fallbackEmployee: string;
  source: string; location: string; duration: number; history: boolean; reminders: boolean;
}
type RecordRow = {
  row_no: number; employee_id: string; booking_time: string; total_duration: number;
  customer_name: string; customer_email: string | null; service_name: string; service_id: string | null;
  price: number | null; status: 'confirmed' | 'completed'; notes: string; import_key: string; cancellation_hash: string | null;
}
type DbResult = { row_no: number; result: ImportResult }

function readOptions(raw: FormDataEntryValue | null): Options {
  const x = JSON.parse(typeof raw === 'string' ? raw : '{}')
  if (!x || typeof x !== 'object' || !x.columns || !x.employees || !x.services || Array.isArray(x.columns) || Array.isArray(x.employees) || Array.isArray(x.services) ||
    typeof x.columns !== 'object' || typeof x.employees !== 'object' || typeof x.services !== 'object' ||
    Object.values(x.columns).some(i => !Number.isInteger(i) || Number(i) < 0 || Number(i) >= 80) ||
    [...Object.values(x.employees), ...Object.values(x.services)].some(id => !isId(id)) ||
    typeof x.fallbackEmployee !== 'string' || (x.fallbackEmployee && !isId(x.fallbackEmployee)) ||
    !isPlainText(x.source, 80) || !isPlainText(x.location, 160) || !Number.isInteger(x.duration) || x.duration < 1 || x.duration > 1440 ||
    typeof x.history !== 'boolean' || typeof x.reminders !== 'boolean') throw new Error('Controleer de importinstellingen.')
  return x
}

function combine(date: string, time: string) {
  if (!time) return date
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(time)) time = time.slice(11)
  if (/^(?:0(?:[.,]\d+)?|[.,]\d+)$/.test(time)) {
    const minutes = Math.round(Number(time.replace(',', '.')) * 1440)
    if (minutes >= 1440) throw new Error('Ongeldige tijd.')
    time = String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
  }
  return date.slice(0, 10) + 'T' + time
}

const timeOnly = /^(?:\d{1,2}:\d\d(?::\d\d)?|0(?:[.,]\d+)?|[.,]\d+)$/

function oneMatch<T extends { name: string }>(source: string, options: T[]) {
  const matches = options.filter(item => identity(item.name) === identity(source))
  return matches.length === 1 ? matches[0] : undefined
}

function normalizeRows(rows: string[][], format: string, options: Options, employees: Employee[], services: Service[], zone: string) {
  const candidates: RecordRow[] = []
  const preview: ImportPreviewRow[] = []
  const map = new Map(Object.entries(options.employees))
  const serviceMap = new Map(Object.entries(options.services))
  const now = Date.now()
  rows.forEach((row, i) => {
    const cell = (field: keyof typeof importColumns) => trimmed(row[options.columns[field] ?? -1] ?? '')
    if (options.location && identity(cell('location')) !== identity(options.location)) return
    const rowNo = format === 'ics' ? i + 1 : i + 2
    const title = cell('customer')
    let customer = title
    let notes = cell('notes')
    const entry: ImportPreviewRow = { row: rowNo, customer: title.slice(0, 150), when: cell('start'), result: 'invalid' }
    preview.push(entry)
    if (/^(cancell?ed|geannuleerd|afgezegd|no[ _-]?show|niet verschenen|annulé|storniert)$/i.test(cell('status'))) {
      entry.result = 'outside'; entry.problem = 'Geannuleerde afspraken en no-shows worden overgeslagen.'; return
    }
    const sourceEmployee = cell('employee')
    const employeeId = sourceEmployee
      ? map.get(sourceEmployee) ?? oneMatch(sourceEmployee, employees)?.id
      : options.fallbackEmployee || (employees.length === 1 ? employees[0].id : undefined)
    const employee = employees.find(member => member.id === employeeId)
    if (!employee) { entry.result = 'mapping'; entry.problem = 'Koppel de medewerker uit het bestand.'; return }
    entry.employee = employee.name
    const email = cell('email').toLowerCase()
    const serviceName = cell('service')
    const mappedService = serviceMap.get(serviceName)
    const service = mappedService ? services.find(item => item.id === mappedService) : oneMatch(serviceName, services)
    if (mappedService && !service) { entry.result = 'mapping'; entry.problem = 'Kies een behandeling van deze vestiging.'; return }
    entry.service = service?.name || serviceName.slice(0, 150)
    const priceText = cell('price').replace(/^€\s*/, '')
    const price = priceText ? Number(priceText.replace(/\s+/g, '').replace(/\.(?=\d{3},)/g, '').replace(',', '.')) : null
    if (format === 'ics' && !isName(customer)) {
      customer = 'Naam onbekend'
      notes = [title, notes].filter(Boolean).join('\n')
    }
    if (!isName(customer) || (email && !isContactEmail(email)) || !isPlainText(notes, 2000, true) ||
      !isPlainText(serviceName, 150) || (price !== null && !isMoney(price))) {
      entry.problem = 'Controleer naam, e-mail, behandeling, prijs of opmerkingen.'
      return
    }
    // Calendar titles can be generic; these rows keep the original title in notes.
    let start: string
    let duration: number
    try {
      const date = cell('start')
      start = calendarInstant(combine(date, cell('time')), zone)
      const end = cell('end')
      duration = end
        ? (Date.parse(calendarInstant(timeOnly.test(end) ? combine(date, end) : end, zone)) - Date.parse(start)) / 60000
        : Number(cell('duration') || service?.duration || options.duration)
      if (!Number.isInteger(duration) || duration < 1 || duration > 1440) throw new Error('Ongeldige duur.')
    } catch { entry.problem = 'Controleer datum, starttijd, tijdzone en duur.'; return }
    entry.when = start
    const startMs = Date.parse(start)
    if (startMs < now - (options.history ? 365 * dayMs : 0) || startMs > now + 366 * dayMs) {
      entry.result = 'outside'; entry.problem = 'Deze afspraak valt buiten de gekozen periode.'; return
    }
    if (startMs >= now && !employee.is_active) { entry.result = 'mapping'; entry.problem = 'Kies een actieve medewerker voor een toekomstige afspraak.'; return }
    const sourceId = cell('externalId')
    const signature = sourceId
      ? [identity(options.source), sourceId]
      : [employee.id, start, identity(email || customer), duration]
    candidates.push({
      row_no: rowNo, employee_id: employee.id, booking_time: start, total_duration: duration,
      customer_name: customer, customer_email: email || null, service_name: service?.name || serviceName || 'Geïmporteerde afspraak',
      service_id: service?.id ?? null, price, status: startMs < now ? 'completed' : 'confirmed', notes,
      import_key: createHash('sha256').update(JSON.stringify(signature)).digest('hex'),
      cancellation_hash: options.reminders && email && startMs >= now ? cancellationHash(randomBytes(32).toString('hex')) : null,
    })
  })
  return { candidates, preview }
}

export async function POST(request: Request) {
  const { searchParams } = new URL(request.url)
  const access = await calendarAccess(searchParams.get('salon'))
  if (access instanceof Response) return access
  const mode = searchParams.get('mode')
  if (mode !== 'inspect' && mode !== 'preview' && mode !== 'commit') return reply({ error: 'Ongeldige importstap.' }, 400)
  const contentType = request.headers.get('content-type')
  if (!contentType?.toLowerCase().startsWith('multipart/form-data;')) return reply({ error: 'Voeg een bestand toe.' }, 415)

  try {
    const bytes = await boundedBody(request, importFileLimit + 160_000)
    const form = await new Response(new Uint8Array(bytes), { headers: { 'Content-Type': contentType } }).formData()
    const upload = form.get('file')
    const zone = form.get('zone')
    if (!(upload instanceof File) || typeof zone !== 'string' || !validTimeZone(zone) || !/^[A-Za-z0-9_+/-]+$/.test(zone)) {
      return reply({ error: 'Kies een geldig bestand en een tijdzone.' }, 400)
    }
    const history = form.get('history') === 'true'
    const parsed = await readImportFile(upload, zone, history)
    if (mode === 'inspect') {
      return reply({ format: parsed.format, columns: parsed.headers, mapping: importColumnGuess(parsed.headers), omitted: parsed.omitted,
        samples: parsed.rows.slice(0, 3).map(row => row.map(cell => cell.slice(0, 80))),
        distinct: parsed.headers.map((_, column) => [...new Set(parsed.rows.map(row => row[column]?.trim()).filter(Boolean))].slice(0, 150)),
        total: parsed.rows.length,
      })
    }
    const options = readOptions(form.get('options'))
    if (options.history !== history || options.columns.start === undefined || options.columns.customer === undefined) {
      return reply({ error: 'Koppel minimaal de naam en de startdatum.' }, 400)
    }
    if (options.columns.location !== undefined && !options.location &&
      new Set(parsed.rows.map(row => identity(row[options.columns.location!] ?? '')).filter(Boolean)).size > 1) {
      return reply({ error: 'Kies één vestiging uit het bestand.' }, 400)
    }
    const db = createAdminClient()
    const [staff, catalog] = await Promise.all([
      db.from('employees').select('id,name,is_active').eq('salon_id', access.salonId).throwOnError(),
      db.from('services').select('id,name,duration').eq('salon_id', access.salonId).throwOnError(),
    ])
    const { candidates, preview } = normalizeRows(parsed.rows, parsed.format, options, staff.data, catalog.data, zone)
    const byRow = new Map(preview.map(row => [row.row, row]))
    const rpc = (rows: RecordRow[], commit: boolean) => db.rpc('barbr_calendar_import', {
      p_salon: access.salonId, p_owner: access.userId, p_rows: rows, p_commit: commit, p_reminders: options.reminders,
    }).throwOnError()
    const checked = candidates.length ? (await rpc(candidates, false)).data as DbResult[] : []
    const results = new Map(checked.map(row => [row.row_no, row.result]))
    const seen = new Set<string>()
    const byEmployee = new Map<string, { start: number; end: number }[]>()
    const ready: RecordRow[] = []
    for (const candidate of candidates) {
      const row = byRow.get(candidate.row_no)!
      row.result = results.get(candidate.row_no) ?? 'invalid'
      if (row.result !== 'ready') continue
      const start = Date.parse(candidate.booking_time)
      const end = start + candidate.total_duration * 60000
      const slots = byEmployee.get(candidate.employee_id) ?? []
      if (seen.has(candidate.import_key)) row.result = 'duplicate'
      else if (slots.some(slot => slot.start < end && slot.end > start)) row.result = 'conflict'
      else {
        ready.push(candidate)
        seen.add(candidate.import_key)
        slots.push({ start, end })
        byEmployee.set(candidate.employee_id, slots)
      }
    }
    if (mode === 'commit' && ready.length) {
      const { data } = await rpc(ready, true)
      for (const row of data as DbResult[]) {
        const entry = byRow.get(row.row_no)
        if (entry) entry.result = row.result
      }
    }
    return reply({ rows: preview, omitted: parsed.omitted })
  } catch (error) {
    if (error instanceof RangeError) return reply({ error: error.message }, 413)
    // Database exceptions may include source rows. Keep them out of responses and logs.
    return reply({ error: 'De import kon niet worden verwerkt. Controleer het bestand en probeer het opnieuw.' }, 400)
  }
}
