import writeExcelFile, { type CellObject, type Row } from 'write-excel-file/universal-single-thread'
import type { CashLedger } from '@/services/contracts'

const colors = {
  ink: '#292018', secondary: '#65594E', brand: '#392B21', line: '#D8C8B7',
  soft: '#F6F1EA', accent: '#E8D2B7', white: '#FFFFFF', negative: '#8B302B',
} as const
const euroFormat = '"€ "#,##0.00;"-€ "#,##0.00'
const headerRow = 10
const columns = [
  { width: 3 }, { width: 17 }, { width: 17 }, { width: 49 },
  { width: 19 }, { width: 18 }, { width: 28 },
]

function cashAmount(cents: number, style?: Omit<CellObject, 'value' | 'type'>): CellObject {
  return {
    align: 'right', alignVertical: 'center', format: euroFormat, ...style,
    ...(cents < 0 && { textColor: colors.negative }), value: cents / 100,
  }
}

function timeCell(time: string): CellObject {
  const [hours, minutes] = time.split(':').map(Number)
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    ? { value: (hours * 60 + minutes) / 1440, format: 'hh:mm', align: 'center' }
    : { value: time, type: String }
}

function vatCell(vat: string): CellObject {
  return /^\d+%$/.test(vat)
    ? { value: Number.parseInt(vat, 10) / 100, format: '0%', align: 'right' }
    : { value: vat, type: String }
}

export function createCashLedgerWorkbook(ledger: CashLedger, salonName: string) {
  const { transactions } = ledger
  const first = headerRow + 1
  const last = headerRow + transactions.length
  const income = transactions.reduce((sum, row) => sum + (row.type === 'Ontvangst' ? row.amount : 0), 0)
  const expenses = transactions.reduce((sum, row) => sum + (row.type === 'Uitgave' ? row.amount : 0), 0)
  const summary = { height: 24, backgroundColor: colors.soft, textColor: colors.ink, alignVertical: 'center' } as const
  const highlighted = { ...summary, backgroundColor: colors.accent, fontWeight: 'bold' } as const
  const titleRule = { bottomBorderStyle: 'thin', bottomBorderColor: colors.line } as const
  const section = { fontWeight: 'bold', textColor: colors.brand, height: 22, alignVertical: 'center' } as const

  const rows: Row[] = [
    [{ height: 9 }],
    [null, { value: 'Kasboek', fontSize: 17, fontWeight: 'bold', textColor: colors.brand, height: 27, ...titleRule },
      titleRule, titleRule, titleRule, titleRule, titleRule],
    [null, { value: 'BARBR', fontWeight: 'bold', textColor: colors.secondary, alignVertical: 'center' }, null,
      { value: salonName, type: String, wrap: true, height: Math.max(22, Math.ceil(salonName.length / 43) * 14), alignVertical: 'center' },
      { value: new Date(`${ledger.day}T00:00:00Z`), format: 'dd-mm-yyyy', align: 'right', alignVertical: 'center' }, null,
      { value: ledger.closed ? 'Kasdag afgesloten' : 'Kasdag open', align: 'center', alignVertical: 'center',
        backgroundColor: ledger.closed ? colors.soft : colors.accent, textColor: colors.ink, fontWeight: 'bold' }],
    [{ height: 8 }],
    [null, { value: 'Dagoverzicht', ...section }],
    [null, { value: 'Startsaldo', ...summary },
      ledger.opening === null ? { value: 'Niet ingevoerd', ...summary, align: 'right' } : cashAmount(ledger.opening, summary),
      { value: 'Contant ontvangen', ...summary, indent: 1 }, cashAmount(income, {
        ...summary, ...(transactions.length > 0 && { formula: `SUMIF(C${first}:C${last},"Ontvangst",E${first}:E${last})` }),
      }), { value: 'Netto kasstroom', ...summary, indent: 1 }, cashAmount(income - expenses, { ...summary, formula: 'E6-E7' })],
    [null, { value: 'Kassaldo BARBR', ...highlighted }, cashAmount(ledger.balance, highlighted),
      { value: 'Contant uitgegeven', ...summary, indent: 1 }, cashAmount(expenses, {
        ...summary, ...(transactions.length > 0 && { formula: `-SUMIF(C${first}:C${last},"Uitgave",E${first}:E${last})` }),
      }), { value: 'Transacties', ...summary, indent: 1 }, { value: transactions.length, ...summary, align: 'right', format: '0' }],
    [{ height: 11 }],
    [null, { value: 'Transacties', ...section }],
    [null, ...['Tijd', 'Type', 'Omschrijving', 'Bedrag', 'Btw', 'Geregistreerd door'].map(label => ({
      value: label, fontWeight: 'bold', backgroundColor: colors.brand, textColor: colors.white,
      align: 'center', alignVertical: 'center', height: 24,
    } as const))],
  ]

  transactions.forEach((row, index) => {
    const expense = row.type === 'Uitgave'
    const style = {
      backgroundColor: index % 2 ? colors.soft : colors.white,
      textColor: colors.ink, alignVertical: 'center',
    } as const
    rows.push([null, { ...style, ...timeCell(row.time) }, { ...style, value: row.type },
      { ...style, value: row.description, type: String, wrap: true,
        height: Math.max(21, Math.ceil(row.description.length / 40) * 14, Math.ceil(row.author.length / 24) * 14) },
      cashAmount(expense ? -row.amount : row.amount, style),
      { ...style, ...vatCell(row.vat) }, { ...style, value: row.author, type: String, wrap: true, indent: 1 }])
  })

  if (!transactions.length) rows.push([null, { value: 'Geen transacties op deze kasdag.', columnSpan: 6,
    fontStyle: 'italic', textColor: colors.secondary, height: 26, alignVertical: 'center' }])

  return writeExcelFile(rows, {
    sheet: 'Kasboek', columns, showGridLines: false, stickyRowsCount: headerRow, orientation: 'landscape',
    ...(transactions.length > 0 && { autoFilter: { from: { row: headerRow, column: 2 }, to: { row: last, column: 7 } } }),
  }, { fontFamily: 'Aptos', fontSize: 10 }).toBlob()
}
