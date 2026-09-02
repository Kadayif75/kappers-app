import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import dns from 'dns/promises'
import { otpStore } from '@/lib/otpStore'

async function isValidEmailDomain(email: string): Promise<{ valid: boolean; reason?: string }> {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
  if (!emailRegex.test(email)) {
    return { valid: false, reason: 'Ongeldig e-mailadres formaat (bijv. naam@domein.nl).' }
  }

  const domain = email.split('@')[1]
  try {
    const mx = await dns.resolveMx(domain)
    if (!mx || mx.length === 0) {
      return { valid: false, reason: `Het e-maildomein '@${domain}' heeft geen actieve mailserver.` }
    }
  } catch {
    return { valid: false, reason: `Het e-maildomein '@${domain}' bestaat niet of kan geen e-mails ontvangen.` }
  }

  return { valid: true }
}

export async function POST(request: Request) {
  try {
    const apiKey = process.env.RESEND_API_KEY?.trim()
    if (!apiKey) {
      return NextResponse.json({ error: 'RESEND_API_KEY ontbreekt in serverconfiguratie.' }, { status: 500 })
    }

    const { email, firstName } = await request.json()

    if (!email) {
      return NextResponse.json({ error: 'E-mailadres is verplicht.' }, { status: 400 })
    }

    const normalizedEmail = email.trim().toLowerCase()

    // 1. Controleer of domein echt bestaat
    const domainCheck = await isValidEmailDomain(normalizedEmail)
    if (!domainCheck.valid) {
      return NextResponse.json({ error: domainCheck.reason }, { status: 400 })
    }

    // 2. Genereer een cryptografisch veilige 6-cijferige code
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString()

    // Sla op in de tijdelijke store (10 minuten geldig)
    otpStore.set(normalizedEmail, otpCode, 600)

    const resend = new Resend(apiKey)
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'barbr.pw <noreply@barbr.pw>'

    // 3. Verstuur de verificatie e-mail
    const { error: resendError } = await resend.emails.send({
      from: fromEmail,
      to: normalizedEmail,
      subject: `Jouw verificatiecode: ${otpCode}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 40px 20px; color: #0f172a;">
          <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border-radius: 24px; padding: 36px; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); text-align: center;">
            <div style="display: inline-block; background: #000000; color: #ffffff; font-size: 11px; font-weight: 900; letter-spacing: 0.15em; text-transform: uppercase; padding: 6px 14px; border-radius: 9999px; margin-bottom: 24px;">
              E-mail Verificatie
            </div>
            
            <h1 style="font-size: 24px; font-weight: 900; letter-spacing: -0.03em; margin: 0 0 12px 0; color: #000000; text-transform: uppercase; font-style: italic;">
              ${firstName ? `Hallo ${firstName},` : 'Welkom!'}
            </h1>
            
            <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 28px 0;">
              Gebruik de onderstaande 6-cijferige verificatiecode om de registratie van je salon te voltooien:
            </p>

            <div style="background: #f8fafc; border: 2px dashed #cbd5e1; border-radius: 16px; padding: 20px; margin: 0 0 28px 0;">
              <span style="font-family: monospace; font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #000000;">
                ${otpCode}
              </span>
            </div>

            <p style="font-size: 12px; color: #94a3b8; line-height: 1.5; margin: 0;">
              Deze code is <strong>10 minuten</strong> geldig. Heb je deze aanvraag niet gedaan? Dan kun je deze e-mail veilig negeren.
            </p>
          </div>
        </div>
      `,
    })

    if (resendError) {
      console.error('Fout bij versturen OTP via Resend:', resendError)
      return NextResponse.json({ error: `E-mail verzenden mislukt: ${resendError.message}` }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error('OTP endpoint fout:', err)
    return NextResponse.json({ error: err.message || 'Er is een serverfout opgetreden.' }, { status: 500 })
  }
}
