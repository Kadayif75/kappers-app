import { readApiJson } from '@/lib/apiRequestPolicy'
import { createClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { isId } from '../employees/manager'
import { limitPublicRequest } from '@/lib/publicRequestLimit'

async function findInvitation(token: unknown) {
  if (typeof token !== 'string' || (!isId(token) && !/^[0-9a-f]{64}$/i.test(token))) return null
  const { data } = await createAdminClient().from('salon_invitations')
    .select('name, email').eq('token', token).eq('status', 'pending').maybeSingle()
  return data
}

function invalidInvitation() {
  return Response.json({ error: 'Deze uitnodiging is ongeldig of al geaccepteerd.' }, { status: 404 })
}

export async function POST(request: Request) {
  const { token, password, preview } = await readApiJson(request) ?? {}
  if (typeof token !== 'string' || (!isId(token) && !/^[0-9a-f]{64}$/i.test(token))) return invalidInvitation()
  const limited = await limitPublicRequest(request, 'accept-invite', 30, 600)
  if (limited) return limited
  if (preview === true) {
    const invitation = await findInvitation(token)
    if (!invitation) return invalidInvitation()
    return Response.json({ success: true, invitation }, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72) {
    return Response.json({ error: 'Controleer de lengte van het wachtwoord.' }, { status: 400 })
  }
  const invitation = await findInvitation(token)
  if (!invitation) return invalidInvitation()

  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.createUser({
    email: invitation.email,
    password,
    email_confirm: true,
    user_metadata: { full_name: invitation.name },
  })

  let userId = data.user?.id
  // An invitation must never reset an existing user's password. This also
  // makes retries safe after Auth succeeded but the database was unavailable.
  if (error?.code === 'email_exists' || error?.code === 'user_already_exists') {
    const auth = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const existing = await auth.auth.signInWithPassword({ email: invitation.email, password })
    userId = existing.data.user?.id
    if (!userId) return Response.json({ error: 'Gebruik het wachtwoord van je bestaande account.' }, { status: 401 })
    await auth.auth.signOut({ scope: 'local' })
  }
  if (!userId) return Response.json({ error: 'Account aanmaken is mislukt. Controleer het wachtwoord.' }, { status: 400 })

  const result = await admin.rpc('accept_salon_invitation', { p_token: token, p_user_id: userId })
  if (result.error) {
    return Response.json({ error: result.error.code === 'PZ001'
      ? 'De salon kan deze uitnodiging momenteel niet koppelen. Neem contact op met de eigenaar.'
      : 'De uitnodiging kon niet worden gekoppeld. Controleer je uitnodiging en probeer opnieuw.' }, { status: 409 })
  }
  return Response.json({ success: true })
}
