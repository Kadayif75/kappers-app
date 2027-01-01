'use server'

import { revalidatePath } from 'next/cache'
import { runAppointmentReminders } from '@/lib/runAppointmentReminders'
import { platformAdminContext } from '../platformData'
import { recordPlatformAction, type PlatformActionResult } from '../activity'

export async function processPlatformReminders(_: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  if (form.get('confirmed') !== 'on') return { error: 'Bevestig het verwerken van de openstaande herinneringen.' }
  return recordPlatformAction(db, { actor_id: actorId, target_kind: 'account', action: 'reminders_run' }, async () => {
    const result = await runAppointmentReminders()
    revalidatePath('/admin/platform/systeem')
    if (!result.stats) return { error: result.error }
    const { sent, skipped, failed, deferred } = result.stats
    const status = `${sent} verzonden, ${skipped} overgeslagen, ${failed} mislukt en ${deferred} uitgesteld.`
    return failed ? { error: status } : { message: status }
  })
}
