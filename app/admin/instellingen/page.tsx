import { mailConfig } from '@/lib/mail'
import { activeSalon } from '@/lib/supabase/management'
import { createClient } from '@/lib/supabase/server'
import SettingsWorkspace from './SettingsWorkspace'

export const metadata = { title: 'Instellingen | BARBR' }

export default async function SettingsPage() {
  const [salon, db] = await Promise.all([activeSalon(), createClient()])
  const { data } = await db.from('salon_preferences')
    .select(`
      address,intro,booking_enabled,cancellation_hours,rules,opening_hours,closures,email,sound,google_connected,updated_at,
      appointment_reminders,appointment_reminder_minutes_before,appointment_reminder_time,appointment_reminder_days_before
    `)
    .eq('salon_id', salon.id).single()
  const initialSettings = data ? { ...data, updated_at: data.updated_at ?? undefined } : null
  return <SettingsWorkspace key={salon.id + ':' + (initialSettings?.updated_at ?? '')}
    mailMode={mailConfig()?.mode} initialSettings={initialSettings} />
}
