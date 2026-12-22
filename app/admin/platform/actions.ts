'use server'

import { revalidatePath } from 'next/cache'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { management } from '@/lib/supabase/management'

export async function setPlatformBookingPause(salonId: string, paused: boolean) {
  const { platformAdmin } = await management()
  if (!platformAdmin) notFound()
  if (typeof paused !== 'boolean' || typeof salonId !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(salonId)) {
    return 'Ongeldige salon of boekingsstatus.'
  }
  const db = createAdminClient()
  const { data: salon, error: salonError } = await db.from('salons').select('slug').eq('id', salonId).maybeSingle()
  if (salonError || !salon) return 'Deze salon kon niet worden gevonden.'
  const { error } = await db.from('kapper_salon_settings')
    .upsert([{ salon_id: salonId, platform_booking_paused: paused }], { defaultToNull: false })
  if (error) return 'De boekingsstatus kon niet worden gewijzigd.'
  revalidatePath('/admin/platform')
  revalidatePath('/' + encodeURIComponent(salon.slug))
  revalidatePath('/embed/' + encodeURIComponent(salon.slug))
  return null
}
