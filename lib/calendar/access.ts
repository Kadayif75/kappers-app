import 'server-only'
import { isId } from '@/lib/inputValidation'
import { createClient } from '@/lib/supabase/server'

export async function calendarAccess(salonId: unknown, ownerOnly = true) {
  if (!isId(salonId)) return Response.json({ error: 'Ongeldige vestiging.' }, { status: 400 })
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return Response.json({ error: 'Log opnieuw in.' }, { status: 401 })
  const { data, error } = await db.from('salon_managers').select('role').eq('salon_id', salonId).eq('user_id', user.id).maybeSingle()
  if (error) return Response.json({ error: 'De vestiging kon niet worden gecontroleerd.' }, { status: 503 })
  if (!data || (ownerOnly && data.role !== 'owner')) return Response.json({ error: 'Geen toegang tot deze vestiging.' }, { status: 403 })
  return { salonId, userId: user.id }
}
