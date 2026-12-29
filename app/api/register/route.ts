import { readApiJson } from '@/lib/apiRequestPolicy'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canReceiveEmail, isContactEmail } from '@/lib/emailValidation'
import { mailConfig, sendMail } from '@/lib/mail'
import { otpStore } from '@/lib/otpStore'
import { isName } from '@/lib/inputValidation'
import { readLanguagePreference } from '@/lib/language'
import { limitPublicRequest } from '@/lib/publicRequestLimit'
import { createPasswordClient, deviceLoginEnforced, finishDeviceLogin, loginBrowser } from '@/lib/supabase/deviceLogin'

async function signInAfterRegistration(email: string, password: string) {
  const enforced = await deviceLoginEnforced()
  const auth = enforced ? createPasswordClient().auth : (await createClient()).auth
  const { data } = await auth.signInWithPassword({ email, password })
  if (!data.session) return false
  if (enforced) {
    try {
      await finishDeviceLogin(auth, data.session, await loginBrowser())
    } catch (problem) {
      await auth.signOut({ scope: 'local' }).catch(() => null)
      throw problem
    }
  }
  return true
}

export async function POST(request: Request) {
  try {
    const body = await readApiJson(request)
    const { email, password, firstName, lastName, otpCode } = body ?? {}
    const address = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (!isName(firstName, 100) || !isName(lastName, 100) || !isContactEmail(address) ||
        typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
      return NextResponse.json({ error: 'Controleer je naam, e-mailadres en wachtwoord. Gebruik minimaal 8 tekens.' }, { status: 400 })
    }
    const limited = await limitPublicRequest(request, 'registration', 12, 600)
    if (limited) return limited

    const language = readLanguagePreference(body?.languagePreference)
    const metadata = { first_name: firstName.trim(), last_name: lastName.trim(), ...(language && { barbr_language: language }) }
    const db = await createClient()
    if (!mailConfig()) {
      if (await deviceLoginEnforced()) {
        return NextResponse.json({ error: 'Registratie is tijdelijk niet beschikbaar.' }, { status: 503 })
      }
      if (!await canReceiveEmail(address)) {
        return NextResponse.json({ error: 'Gebruik een geldig e-mailadres zonder tijdelijke inbox.' }, { status: 400 })
      }
      const { data, error } = await db.auth.signUp({
        email: address, password,
        options: { data: metadata, emailRedirectTo: new URL('/login', request.url).href },
      })
      if (error) return NextResponse.json({ error: 'Aanmelden mislukt. Controleer je gegevens of probeer het later opnieuw.' }, { status: 400 })
      return NextResponse.json({ success: true, signedIn: Boolean(data.session), confirmationRequired: !data.session })
    }

    if (typeof otpCode !== 'string' || !/^\d{6}$/.test(otpCode) || !await otpStore.verify(address, otpCode)) {
      return NextResponse.json({ error: 'De verificatiecode is ongeldig of verlopen. Vraag zo nodig een nieuwe code aan.' }, { status: 400 })
    }

    const { data, error } = await createAdminClient().auth.admin.createUser({
      email: address, password, email_confirm: true, user_metadata: metadata,
    })
    if (error || !data.user) {
      return NextResponse.json({ error: 'Account aanmaken mislukt. Controleer je gegevens of log in als je al een account hebt.' }, { status: 400 })
    }

    const [signedIn, welcomed] = await Promise.all([
      signInAfterRegistration(address, password).catch(() => false),
      sendMail({
        to: address, subject: 'Welkom bij BARBR', title: 'Welkom bij BARBR', greeting: `Hallo ${metadata.first_name},`,
        description: 'Je account is klaar. Log in om je salon in te stellen of een abonnement te kiezen.',
        action: { label: 'Naar BARBR', path: '/login' },
      }, 'welcome/' + data.user.id).catch(() => false),
    ])
    return NextResponse.json({ success: true, signedIn, welcomed })
  } catch {
    return NextResponse.json({ error: 'De registratie kon niet worden voltooid.' }, { status: 500 })
  }
}
