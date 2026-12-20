import { createClient } from '@/lib/supabase/server'

export function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
}

export async function managerFor(salonId: unknown) {
  if (!isId(salonId)) return Response.json({ error: 'Ongeldige salon.' }, { status: 400 })

  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return Response.json({ error: 'Log opnieuw in.' }, { status: 401 })

  const { data: membership, error } = await db.from('salon_managers')
    .select('salon_id').eq('salon_id', salonId).eq('user_id', user.id).maybeSingle()
  if (error) return Response.json({ error: 'Salontoegang controleren is mislukt.' }, { status: 500 })
  if (!membership) return Response.json({ error: 'Geen toegang tot deze salon.' }, { status: 403 })
  return { db, salonId }
}
