import 'server-only'
import { readBookingReadiness } from '@/lib/supabase/bookingReadiness'
import type { createAdminClient } from '@/lib/supabase/admin'

export type { BookingEmployee as PlatformEmployee, BookingService as PlatformService } from '@/lib/supabase/bookingReadiness'

export async function salonDiagnostics(db: ReturnType<typeof createAdminClient>, salonId: string, checkAvailability: boolean) {
  const [readiness, widget] = await Promise.all([
    readBookingReadiness(db, salonId, checkAvailability),
    db.from('salon_embed_policies').select('origins').eq('salon_id', salonId).maybeSingle<{ origins: string[] | null }>().throwOnError(),
  ])
  return { ...readiness, widget: widget.data }
}
