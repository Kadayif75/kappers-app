import 'server-only'
import { createAdminClient } from './supabase/admin'
import { createClient } from './supabase/server'
import { platformAvailable } from './platform'

export async function publicBookingAccess(db: ReturnType<typeof createAdminClient>, salonId: string) {
  const [{ data }, platformSettings] = await Promise.all([
    db.rpc('kapper_booking_allowed', { p_salon: salonId }).throwOnError(),
    platformAvailable() ? db.from('kapper_salon_settings').select('platform_booking_paused')
      .eq('salon_id', salonId).maybeSingle().throwOnError() : null,
  ])
  if (platformSettings?.data?.platform_booking_paused) return { bookable: false, developerPreview: false }
  const normal = { bookable: data === true, developerPreview: false }
  if (normal.bookable || process.env.NODE_ENV !== 'development' || process.env.BARBR_DEV_BOOKING_SALON_ID !== salonId) return normal

  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) return normal
  const [owner, settings, salon] = await Promise.all([
    session.from('salon_managers').select('salon_id').eq('salon_id', salonId)
      .eq('user_id', user.id).eq('role', 'owner').maybeSingle().throwOnError(),
    db.from('kapper_salon_settings').select('booking_enabled,requires_subscription')
      .eq('salon_id', salonId).maybeSingle().throwOnError(),
    db.from('salons').select('platform_archived_at').eq('id', salonId).maybeSingle().throwOnError(),
  ])
  const preview = Boolean(owner.data && settings.data?.booking_enabled && settings.data.requires_subscription &&
    salon.data && !salon.data.platform_archived_at)
  return { bookable: preview, developerPreview: preview }
}
