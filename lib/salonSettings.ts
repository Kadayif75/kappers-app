import type { SoundPreference } from '@/services/contracts'

type TimeRange = { start: string; end: string }

export type OpeningDay = { open: boolean; slots: TimeRange[] }
export type Closure = TimeRange & { id: string; name: string; message: string }
export type SalonRules = { evening: string; lead: number; cancel: number; move: number; fee: number }
export type EmailPreference = { new: boolean; cancel: boolean; moved: boolean }

export type ReminderPreferences = {
  appointment_reminders: boolean
  appointment_reminder_minutes_before: number
  appointment_reminder_time: string | null
  appointment_reminder_days_before: number
}

export type SalonPreferences = {
  address: string
  intro: string
  booking_enabled: boolean
  cancellation_hours: number
  rules: SalonRules
  opening_hours: OpeningDay[]
  closures: Closure[]
  email: EmailPreference
  sound: SoundPreference
} & ReminderPreferences

export type SalonSettingChanges = Partial<SalonPreferences>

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
