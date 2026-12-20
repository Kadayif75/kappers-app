type TimeRange = { start: string; end: string }

export type OpeningDay = { open: boolean; slots: TimeRange[] }
export type Closure = TimeRange & { id: string; name: string; message: string }
export type SalonRules = { evening: string; lead: number; cancel: number; move: number; fee: number }
export type EmailPreference = { new: boolean; cancel: boolean; moved: boolean }

export function minutes(time: string) {
  const [hours, mins] = time.split(':').map(Number)
  return hours * 60 + mins
}

export function closedPeriods(closures: Closure[], date: string) {
  return closures.filter(item => item.start.slice(0, 10) <= date && item.end.slice(0, 10) >= date)
    .map(item => ({
      start: item.start.length === 10 || item.start.slice(0, 10) < date ? 0 : minutes(item.start.slice(11)),
      end: item.end.length === 10 || item.end.slice(0, 10) > date ? 1440 : minutes(item.end.slice(11)),
    }))
}
