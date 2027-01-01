type Entry = { id: string; title: string; start: string; end: string; location?: string; updated?: string }

function escape(value: string) {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, '\\$&')
}

function stamp(value: string) {
  return new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, '')
}

function fold(line: string) {
  let output = ''
  let width = 0
  for (const point of line) {
    const bytes = Buffer.byteLength(point)
    if (width + bytes > 75) {
      output += '\r\n '
      width = 1
    }
    output += point
    width += bytes
  }
  return output
}

export function calendarDocument(title: string, entries: Entry[]) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BARBR//Agenda//NL', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + escape(title)]
  for (const entry of entries) {
    lines.push('BEGIN:VEVENT', 'UID:' + escape(entry.id) + '@barbr.pw', 'DTSTAMP:' + stamp(entry.updated ?? entry.start),
      'DTSTART:' + stamp(entry.start), 'DTEND:' + stamp(entry.end), 'SUMMARY:' + escape(entry.title), 'CLASS:PRIVATE')
    if (entry.location) lines.push('LOCATION:' + escape(entry.location))
    lines.push('END:VEVENT')
  }
  return lines.map(fold).join('\r\n') + '\r\nEND:VCALENDAR\r\n'
}
