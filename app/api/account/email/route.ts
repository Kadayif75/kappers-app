import { canReceiveEmail } from '@/lib/emailValidation'
import { limitEmailRequest, limitPublicRequest } from '@/lib/publicRequestLimit'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const appUrl = process.env.NEXT_PUBLIC_BASE_URL || ''
  if (!origin || (origin !== new URL(request.url).origin &&
    (!URL.canParse(appUrl) || origin !== new URL(appUrl).origin))) {
    return Response.json({ error: 'Ongeldige aanvraag.' }, { status: 403 })
  }
  const db = await createClient()
  const { data: { user }, error: authError } = await db.auth.getUser()
  if (authError || !user) return Response.json({ error: 'Log opnieuw in.' }, { status: 401 })

  const limited = await limitPublicRequest(request, 'account-email', 6, 600)
  if (limited) return limited
  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!email || email === user.email?.toLowerCase() || !await canReceiveEmail(email)) {
    return Response.json({ error: 'Vul een nieuw, geldig e-mailadres zonder tijdelijke inbox in.' }, { status: 400 })
  }
  const emailLimit = await limitEmailRequest(email)
  if (emailLimit) return emailLimit
  const { error } = await db.auth.updateUser({ email }, { emailRedirectTo: new URL('/account-bevestigen', origin).href })
  if (error) return Response.json({ error: 'De wijziging kon niet worden aangevraagd. Probeer het later opnieuw.' }, { status: 400 })
  return Response.json({ success: true })
}
