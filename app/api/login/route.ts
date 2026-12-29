import { readApiJson } from '@/lib/apiRequestPolicy'
import { randomInt } from 'node:crypto'
import { isIP } from 'node:net'
import { after } from 'next/server'
import { readAccountPreferences } from '@/lib/accountPreferences'
import { deviceName } from '@/lib/deviceName'
import { isEmail, mailConfig, sendMail } from '@/lib/mail'
import { deviceOtpStore } from '@/lib/otpStore'
import { limitDeviceCodeRequest, limitPublicRequest } from '@/lib/publicRequestLimit'
import { createClient } from '@/lib/supabase/server'
import { createPasswordClient, deviceLoginEnforced, finishDeviceLogin, knownLoginBrowser, loginBrowser } from '@/lib/supabase/deviceLogin'

const dateTime = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Amsterdam' })

function sendLoginAlert(request: Request, to: string) {
  const onVercel = process.env.VERCEL === '1'
  const address = onVercel ? request.headers.get('x-vercel-forwarded-for')?.trim() ?? '' : ''
  const country = onVercel ? request.headers.get('x-vercel-ip-country') ?? '' : ''
  let city = ''
  if (onVercel) {
    try { city = decodeURIComponent(request.headers.get('x-vercel-ip-city') ?? '').slice(0, 100) } catch { /* No city for this request. */ }
  }
  const location = [city, /^[A-Z]{2}$/.test(country) ? country : ''].filter(Boolean).join(', ')
  const details: [string, string][] = [
    ['Account', to],
    ['Geschatte locatie', location || 'Onbekend'],
    ['Tijdstip', `${dateTime.format(new Date())} (Nederlandse tijd)`],
    ['Apparaat', deviceName(request.headers.get('user-agent'))],
    ['IP-adres', isIP(address) ? address : 'Onbekend'],
  ]
  after(async () => {
    await sendMail({
      to, subject: 'Nieuwe aanmelding bij BARBR', title: 'Ingelogd op een nieuw apparaat',
      description: 'Deze aanmelding is bevestigd met een code uit je mailbox.', details,
      footnote: 'Herken je deze aanmelding niet? Wijzig je wachtwoord en log op alle apparaten uit via je accountinstellingen.',
    })
  })
}

function loginResponse(error: string, status: number) {
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return loginResponse('Verstuur je inloggegevens als JSON.', 415)
  }
  const body = await readApiJson(request)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = body?.password
  const code = body?.code
  if (!isEmail(email) || typeof password !== 'string' || !password || Buffer.byteLength(password) > 1024 ||
      (code !== undefined && (typeof code !== 'string' || !/^\d{6}$/.test(code)))) {
    return loginResponse('Controleer je inloggegevens.', 400)
  }

  try {
    const limited = await limitPublicRequest(request, 'account-login', 30, 600)
    if (limited) return limited
    const enforced = await deviceLoginEnforced()
    const provisional = createPasswordClient()
    const db = await createClient()
    const auth = enforced ? provisional.auth : db.auth
    const { data: { session, user }, error } = await auth.signInWithPassword({ email, password })
    if (error || !session || !user?.email || !user.email_confirmed_at) {
      return loginResponse('Inloggen is mislukt. Controleer je e-mailadres en wachtwoord.', 401)
    }

    if (enforced) {
      let completed = false
      try {
        const browser = await loginBrowser()
        const knownDevice = await knownLoginBrowser(user.id, browser.hash)
        if (!knownDevice) {
          if (code === undefined) {
            if (!mailConfig()) return loginResponse('Inlogcodes versturen is tijdelijk niet beschikbaar.', 503)
            const mailLimit = await limitDeviceCodeRequest(user.id)
            if (mailLimit) return mailLimit
            const otp = String(randomInt(100000, 1000000))
            if (!await deviceOtpStore.set(user.id, browser.hash, otp)) return loginResponse('Wacht een minuut voordat je een nieuwe code aanvraagt.', 429)
            if (!await sendMail({
              to: user.email, subject: 'Je BARBR-inlogcode', title: 'Bevestig je nieuwe apparaat',
              description: 'Vul deze code in op het apparaat waarop je probeert in te loggen. De code is 10 minuten geldig.',
              code: { label: 'Inlogcode', value: otp }, footnote: 'Deel deze code met niemand. Negeer deze e-mail als je zelf niet probeert in te loggen.',
            })) return loginResponse('Je inlogcode kon niet worden verzonden. Probeer het over een minuut opnieuw.', 503)
            browser.remember()
            return Response.json({ requiresCode: true }, { headers: { 'Cache-Control': 'no-store' } })
          }
          if (!await deviceOtpStore.verify(user.id, browser.hash, code)) {
            return loginResponse('De inlogcode is ongeldig of verlopen. Vraag zo nodig een nieuwe code aan.', 401)
          }
        }
        await finishDeviceLogin(auth, session, browser)
        completed = true
        if (!knownDevice) sendLoginAlert(request, user.email)
      } finally {
        if (!completed) await auth.signOut({ scope: 'local' }).catch(() => null)
      }
    }

    const preferences = readAccountPreferences(user.user_metadata)
    const [manager, employee] = await Promise.all([
      db.from('salon_managers').select('id').eq('user_id', user.id).limit(1).maybeSingle(),
      db.from('employees').select('id').eq('user_id', user.id).eq('is_active', true).limit(1).maybeSingle(),
    ])
    if (manager.error || employee.error) return loginResponse('Je salongegevens konden niet worden geladen.', 503)
    const destination = manager.data ? `/admin/${preferences.startPage}` : employee.data ? '/employee/dashboard'
      : body?.registered === true ? '/admin/welkom' : '/admin/dashboard'
    return Response.json({ destination, theme: preferences.hasSavedTheme ? preferences.theme : null }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return loginResponse('Inloggen is tijdelijk niet beschikbaar. Probeer het opnieuw.', 503)
  }
}
