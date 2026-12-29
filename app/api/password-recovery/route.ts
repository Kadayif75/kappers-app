import { readApiJson } from '@/lib/apiRequestPolicy'
import { reportOperationFailure } from '@/lib/operationalLog'
import { createHmac } from 'node:crypto'
import { after } from 'next/server'
import { isEmail, mailConfig, sendMail } from '@/lib/mail'
import { createAdminClient } from '@/lib/supabase/admin'
import { limitPublicRequest } from '@/lib/publicRequestLimit'

export async function POST(request: Request) {
  const body = await readApiJson(request)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!isEmail(email)) return Response.json({ error: 'Controleer je e-mailadres.' }, { status: 400 })
  const limited = await limitPublicRequest(request, 'password-recovery', 10, 600)
  if (limited) return limited
  if (!mailConfig()) return Response.json({ useSupabase: true })

  // Keep the response and response time independent of whether the account exists.
  after(async () => {
    try {
      const db = createAdminClient()
      // Reuse the atomic one-minute cooldown in its own namespace. Do not store a recovery token.
      const digest = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update('recovery:' + email).digest('hex')
      const limit = await db.rpc('kapper_set_otp', { p_email: 'recovery:' + digest, p_digest: digest })
      if (limit.error) throw limit.error
      if (!limit.data) return

      const { data, error } = await db.auth.admin.generateLink({ type: 'recovery', email })
      if (error || !data.properties?.hashed_token || data.user?.email?.toLowerCase() !== email) return
      await sendMail({
        to: email, subject: 'Stel je BARBR-wachtwoord opnieuw in', title: 'Nieuw wachtwoord instellen',
        description: 'We hebben een verzoek ontvangen om je wachtwoord te wijzigen. Met de knop hieronder kies je een nieuw wachtwoord.',
        action: {
          label: 'Wachtwoord wijzigen',
          path: '/login?herstel=1#herstel=' + encodeURIComponent(data.properties.hashed_token),
        },
        footnote: 'Heb je dit niet aangevraagd? Negeer deze e-mail. Deel de link met niemand.',
      })
    } catch {
      reportOperationFailure('account.password-recovery')
    }
  })
  return Response.json({ success: true })
}
