import type { Closure, OpeningDay, SalonSettingChanges } from '@/lib/salonSettings'
import type { WidgetConfig } from '@/lib/widgetsConfig'
import type { CashCommand, SoundPreference } from '@/services/contracts'
import { createClient } from './client'
import { countWaitingCustomers, readCashLedger, readSalonReviews } from './workspaceReads'

export const loadCashLedger = (salonId: string, day: string) => readCashLedger(createClient(), salonId, day)
export const loadSalonReviews = (salonId: string) => readSalonReviews(createClient(), salonId)
export const loadWaitingCount = (salonId: string, day: string) => countWaitingCustomers(createClient(), salonId, day)

export async function saveCashDay(salonId: string, command: CashCommand) {
  const db = createClient()
  if (command.kind === 'entry') {
    const { error } = await db.from('kapper_cash_entries').insert({
      id: command.id, salon_id: salonId, occurred_on: command.day, kind: command.direction,
      payment_method: 'cash', amount_cents: command.amount, vat: command.vat, description: command.description,
    })
    return { ok: !error || error.code === '23505' }
  }
  const { error } = await db.from('cash_days').upsert({
    salon_id: salonId, day: command.day,
    ...(command.kind === 'opening' ? { opening: command.amount } : { closed: true }),
  }, { onConflict: 'salon_id,day' })
  return { ok: !error }
}

export async function saveReviewVisibility(salonId: string, id: string, featured: boolean) {
  const { error } = await createClient().from('kapper_reviews').update({ published: featured })
    .eq('id', id).eq('salon_id', salonId).select('id').single()
  return { ok: !error }
}

export async function loadOpeningHours(salonId: string): Promise<{ opening_hours: OpeningDay[]; closures: Closure[] }> {
  const { data } = await createClient().from('salon_preferences').select('opening_hours,closures')
    .eq('salon_id', salonId).single().throwOnError()
  return data as { opening_hours: OpeningDay[]; closures: Closure[] }
}

export async function loadSoundPreference(salonId: string): Promise<SoundPreference> {
  const { data } = await createClient().from('salon_preferences').select('sound').eq('salon_id', salonId).single().throwOnError()
  return data.sound as SoundPreference
}

export async function saveSalonSettings(salonId: string, changes: SalonSettingChanges, revision?: string): Promise<string | null> {
  const table = createClient().from('kapper_salon_settings')
  const mutation = revision === undefined ? table.insert({ salon_id: salonId, ...changes })
    : table.update(changes).eq('salon_id', salonId).eq('updated_at', revision)
  const { data, error } = await mutation.select('updated_at').maybeSingle()
  if (error && error.code !== '23505') throw new Error('Saloninstellingen konden niet worden opgeslagen.')
  return data?.updated_at ?? null
}

export async function loadScreens(salonId: string, signal: AbortSignal) {
  const { data, error } = await createClient().from('screens').select('id,name').eq('salon_id', salonId)
    .order('created_at').abortSignal(signal)
  return { screens: data, ok: !error }
}

type DashboardSettings = { widgets: WidgetConfig[]; note: string }

export async function loadDashboardSettings(salonId: string): Promise<Partial<DashboardSettings> | null> {
  const { data } = await createClient().from('dashboard_preferences').select('widgets,note')
    .eq('salon_id', salonId).maybeSingle().throwOnError()
  return data
}

export async function saveDashboardSettings(salonId: string, patch: Partial<DashboardSettings>) {
  const { error } = await createClient().from('dashboard_preferences')
    .upsert({ salon_id: salonId, ...patch }, { onConflict: 'salon_id,user_id' })
  return { ok: !error }
}

export async function loadEmployeeCalendar(employeeId: string, from: string, until: string) {
  const { data, error } = await createClient().from('bookings')
    .select('id,booking_time,customer_name,notes,service_names,total_price,total_duration')
    .eq('employee_id', employeeId).neq('status', 'cancelled')
    .gte('booking_time', from).lt('booking_time', until).order('booking_time')
  return { bookings: data ?? [], ok: !error }
}
