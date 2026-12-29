import { readApiJson } from '@/lib/apiRequestPolicy'
import { canReceiveEmail, invitationMessage, mailConfig, sendMail } from '@/lib/mail'
import { createAdminClient } from '@/lib/supabase/admin'
import { isId, managerFor } from '../employees/manager'
import { limitEmailRequest } from '@/lib/publicRequestLimit'

export async function POST(request: Request) {
  const body = await readApiJson(request)
  const access = await managerFor(body?.salon_id)
  if (access instanceof Response) return access
  if (!isId(body.id)) return Response.json({ error: 'Ongeldige uitnodiging.' }, { status: 400 })
  if (!mailConfig()) return Response.json({ error: 'E-mailverzending is niet ingesteld.' }, { status: 503 })

  const { data: invitation } = await createAdminClient().from('salon_invitations')
    .select('name,email,token').eq('id', body.id).eq('salon_id', access.salonId)
    .eq('status', 'pending').maybeSingle()
  if (!invitation) return Response.json({ error: 'Uitnodiging niet gevonden.' }, { status: 404 })
  const { data: salon } = await access.db.from('salons').select('name').eq('id', access.salonId).single()
  if (!salon) return Response.json({ error: 'Salon niet gevonden.' }, { status: 404 })
  if (!await canReceiveEmail(invitation.email)) {
    return Response.json({ error: 'Controleer het e-mailadres en het maildomein.' }, { status: 400 })
  }
  const limited = await limitEmailRequest(invitation.email)
  if (limited) return limited

  const sent = await sendMail(invitationMessage(invitation, salon.name))
  if (!sent) return Response.json({ error: 'Versturen is mislukt.' }, { status: 502 })
  return Response.json({ success: true })
}
