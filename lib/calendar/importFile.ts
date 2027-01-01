import 'server-only'
import { parse } from 'csv-parse/sync'
import { readSheet } from 'read-excel-file/node'
import { fromBuffer, type ZipFile } from 'yauzl'
import { calendarEvents } from './icalInput'
import { dayMs } from './time'

export const importFileLimit = 2 * 1024 * 1024
export const importRowLimit = 1000
const importColumnLimit = 80

async function checkWorkbook(file: Buffer) {
  const zip = await new Promise<ZipFile>((resolve, reject) =>
    fromBuffer(file, { lazyEntries: true, validateEntrySizes: true }, (error, value) =>
      error || !value ? reject(error ?? new Error('Ongeldig Excel-bestand.')) : resolve(value)))
  await new Promise<void>((resolve, reject) => {
    let count = 0
    let size = 0
    function fail(error: Error) { zip.close(); reject(error) }
    zip.once('error', fail)
    zip.once('end', resolve)
    zip.on('entry', entry => {
      size += entry.uncompressedSize
      if (++count > 300 || size > 24 * 1024 * 1024) return fail(new RangeError('Het uitgepakte Excel-bestand is te groot.'))
      if (entry.fileName.endsWith('/')) return zip.readEntry()
      zip.openReadStream(entry, (error, stream) => {
        if (error || !stream) return fail(error ?? new Error('Ongeldig Excel-bestand.'))
        stream.once('error', fail)
        stream.once('end', () => zip.readEntry())
        stream.resume()
      })
    })
    zip.readEntry()
  })
}

function spreadsheetCell(cell: unknown) {
  if (cell instanceof Date) {
    const iso = cell.toISOString()
    if (cell.getUTCFullYear() < 1901) return iso.slice(11, 19)
    return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso.slice(0, 19)
  }
  return cell == null ? '' : String(cell).trim()
}

function csvRows(file: Buffer) {
  let text: string
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(file) }
  catch { text = new TextDecoder('windows-1252').decode(file) }
  const split = [',', ';', '\t'].map(delimiter => {
    try {
      const header = (parse(text, { delimiter, to: 1, bom: true, skip_empty_lines: true, max_record_size: 12000 }) as string[][])[0]
      return { delimiter, width: header?.length ?? 0 }
    } catch { return { delimiter, width: 0 } }
  }).sort((a, b) => b.width - a.width)[0]
  return parse(text, { delimiter: split.delimiter, bom: true, skip_empty_lines: true, relax_column_count_less: true,
    trim: true, max_record_size: 12000, to: importRowLimit + 2 }) as string[][]
}

export async function readImportFile(upload: File, zone: string, includeHistory: boolean) {
  if (!upload.size || upload.size > importFileLimit) throw new RangeError('Kies een bestand van maximaal 2 MB.')
  const file = Buffer.from(await upload.arrayBuffer())
  const name = upload.name.toLowerCase()
  if (name.endsWith('.ics') || name.endsWith('.ical')) {
    const from = new Date(Date.now() - (includeHistory ? 365 : 1) * dayMs)
    const until = new Date(Date.now() + 366 * dayMs)
    const { events, omitted } = calendarEvents(file, from, until, zone, importRowLimit)
    const timed = events.filter(event => !event.allDay)
    return {
      format: 'ics',
      headers: ['Naam klant', 'Datum', 'Einde', 'Afspraak-ID uit bron', 'Opmerkingen'],
      rows: timed.map(event => [event.title, event.start, event.end, event.id, event.description]),
      omitted: omitted + events.length - timed.length,
    } as const
  }
  let rows: string[][]
  if (name.endsWith('.xlsx')) {
    await checkWorkbook(file)
    rows = (await readSheet(file, 1)).map(row => row.map(spreadsheetCell))
  } else if (name.endsWith('.csv')) {
    rows = csvRows(file)
  } else {
    throw new Error('Gebruik CSV, Excel (.xlsx) of iCal (.ics).')
  }
  rows = rows.filter(row => row.some(Boolean))
  const [headers, ...entries] = rows
  if (!headers?.length || !entries.length) throw new Error('Het bestand bevat geen afspraakregels onder de kolomnamen.')
  if (entries.length > importRowLimit) throw new RangeError('Importeer maximaal 1000 afspraken per bestand.')
  if (rows.some(row => row.length > importColumnLimit || row.some(cell => cell.length > 2000))) {
    throw new RangeError('Gebruik maximaal 80 kolommen en 2000 tekens per cel.')
  }
  return { format: 'table', headers, rows: entries, omitted: 0 } as const
}
