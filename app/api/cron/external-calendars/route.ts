import { createHash } from 'node:crypto'
import { syncExternalCalendars } from '@/lib/calendar/externalSync'
import { createAdminClient } from '@/lib/supabase/admin'

export const maxDuration = 30

export async function POST(request: Request) {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('authorization') ?? '')?.[1]
  if (!token) return new Response(null, { status: 401 })
  try {
    const { data: authorized } = await createAdminClient().rpc('barbr_external_calendar_cron_allowed', {
      p_digest: createHash('sha256').update(token).digest('hex'),
    }).throwOnError()
    if (authorized !== true) return new Response(null, { status: 401 })
    const result = await syncExternalCalendars()
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return new Response(null, { status: 503 })
  }
}
