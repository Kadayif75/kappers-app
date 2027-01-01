import 'server-only'
import type { createAdminClient } from '@/lib/supabase/admin'

export type ExternalBlock = { employee_id: string; starts_at: string; ends_at: string }

export async function readExternalBusy(db: ReturnType<typeof createAdminClient>, salonId: string, from: string, until: string, employeeId?: string) {
  const result: ExternalBlock[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data } = await db.rpc('barbr_calendar_busy', {
      p_salon: salonId, p_employee: employeeId ?? null, p_from: from, p_until: until,
    }).range(offset, offset + pageSize - 1).throwOnError()
    if (!Array.isArray(data)) throw new Error('Ongeldige agendagegevens.')
    result.push(...data)
    if (data.length < pageSize) return result
  }
}
