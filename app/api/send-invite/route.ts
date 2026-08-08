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
        <div style="font-family: sans-serif; padding: 20px; color: #0f172a;">
          <h2 style="font-size: 20px; font-weight: bold;">Hallo ${name},</h2>
          <p>Je bent uitgenodigd om als medewerker aan de slag te gaan in ons dashboard.</p>
          <p style="margin-top: 24px; margin-bottom: 24px;">
            <a href="${inviteLink}" style="background-color: #0f172a; color: #ffffff; padding: 12px 24px; rounded-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">
              Uitnodiging Accepteren
            </a>
          </p>
          <p style="font-size: 12px; color: #64748b;">Als de knop niet werkt, kopieer dan deze link: ${inviteLink}</p>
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