import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import dns from 'dns/promises'

async function isValidEmailDomain(email: string): Promise<{ valid: boolean; reason?: string }> {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
  if (!emailRegex.test(email)) {
    return { valid: false, reason: 'Ongeldig e-mailadres formaat (bijv. naam@domein.nl).' }
  }

  const domain = email.split('@')[1]
  try {
    const mx = await dns.resolveMx(domain)
    if (!mx || mx.length === 0) {
      return { valid: false, reason: `Het domein '@${domain}' kan geen e-mails ontvangen.` }
    }
  } catch {
    return { valid: false, reason: `Het domeindomein '@${domain}' bestaat niet of heeft geen actieve mailserver.` }
  }

  return { valid: true }
}

// Zorg dat je NEXT_PUBLIC_BASE_URL (bijv. http://localhost:3000) en RESEND_API_KEY in je .env.local staan
export async function POST(request: Request) {
  try {
    const apiKey = process.env.RESEND_API_KEY?.trim()
    if (!apiKey) {
      console.error("Fout: RESEND_API_KEY ontbreekt in .env.local")
      return NextResponse.json({ error: 'RESEND_API_KEY ontbreekt in .env.local' }, { status: 500 })
    }

    const resend = new Resend(apiKey)
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'barbr.pw <noreply@barbr.pw>'

    const { email, name, token } = await request.json()

    if (!email || !name || !token) {
      return NextResponse.json({ error: 'Ontbrekende gegevens' }, { status: 400 })
    }

    // E-mail & Domein verificatie
    const emailCheck = await isValidEmailDomain(email.trim().toLowerCase())
    if (!emailCheck.valid) {
      return NextResponse.json({ error: emailCheck.reason }, { status: 400 })
    }

    const inviteLink = `${baseUrl}/invite?token=${token}`

    // Stuur de mail via Resend
    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: email,
      subject: 'Uitnodiging: Word kapper bij onze salon!',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 40px 20px; color: #0f172a;">
          <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 24px; padding: 36px; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
            <div style="display: inline-block; background: #0f172a; color: #ffffff; font-size: 11px; font-weight: 900; letter-spacing: 0.15em; text-transform: uppercase; padding: 6px 14px; border-radius: 9999px; margin-bottom: 24px;">
              Team Uitnodiging
            </div>
            <h1 style="font-size: 24px; font-weight: 900; letter-spacing: -0.03em; margin: 0 0 12px 0; color: #000000; text-transform: uppercase; font-style: italic;">
              Hallo ${name},
            </h1>
            <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 28px 0;">
              Je bent uitgenodigd om als medewerker aan de slag te gaan in het salon dashboard. Klik op de knop hieronder om je profiel te activeren.
            </p>
            <div style="margin-bottom: 28px;">
              <a href="${inviteLink}" style="display: inline-block; background: #000000; color: #ffffff; padding: 14px 28px; border-radius: 16px; font-weight: 900; font-size: 11px; text-transform: uppercase; letter-spacing: 0.15em; text-decoration: none;">
                Uitnodiging Accepteren →
              </a>
            </div>
            <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 28px 0 20px 0;" />
            <p style="font-size: 11px; color: #94a3b8; line-height: 1.5; margin: 0;">
              Werkt de knop niet? Kopieer en plak dan de volgende link in je browser:<br />
              <a href="${inviteLink}" style="color: #64748b; word-break: break-all;">${inviteLink}</a>
            </p>
          </div>
        </div>
      `,
    })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, data })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}