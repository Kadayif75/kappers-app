import { createClient } from '@/lib/supabase/server'
import { deviceName } from '@/lib/deviceName'

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' }
  const db = await createClient()
  const { data: { user }, error: authError } = await db.auth.getUser()
  if (authError || !user) return Response.json({ error: 'Log opnieuw in.' }, { status: 401, headers })

  const { data, error } = await db.rpc('barbr_account_sessions')
  if (error || !Array.isArray(data) || !data.length) {
    return Response.json({
      sessions: [{ current: true, device: deviceName(request.headers.get('user-agent')), signedInAt: null, refreshedAt: null }],
      partial: true,
    }, { headers })
  }
  return Response.json({
    sessions: data.map((row: { current_session: boolean; device: string | null; signed_in_at: string; refreshed_at: string | null }) => ({
      current: row.current_session,
      device: deviceName((row.current_session && request.headers.get('user-agent')) || row.device),
      signedInAt: row.signed_in_at,
      refreshedAt: row.refreshed_at,
    })),
    partial: false,
  }, { headers })
}
