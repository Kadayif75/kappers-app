import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import dns from 'dns/promises'

import { otpStore } from '@/lib/otpStore'

async function isValidEmailDomain(email: string): Promise<{ valid: boolean; reason?: string }> {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
  if (!emailRegex.test(email)) {
    return { valid: false, reason: `Ongeldig e-mailadres formaat (${email}).` }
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
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()

    if (!supabaseUrl || !serviceRoleKey || supabaseUrl.includes('your-project-id')) {
      return NextResponse.json(
        { error: 'Serverconfiguratiefout: NEXT_PUBLIC_SUPABASE_URL of SUPABASE_SERVICE_ROLE_KEY ontbreekt of is ongeldig in .env.local' },
        { status: 500 }
      )
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    })
    const resend = new Resend(process.env.RESEND_API_KEY)

    const body = await request.json()
    const { 
      firstName, 
      lastName, 
      email, 
      password, 
      salonName, 
      slug, 
      phoneNumber, 
      country, 
      kvkNumber, 
      employees,
      otpCode
    } = body

    // 0. Verificatiecode (OTP) controle
    if (!otpCode) {
      return NextResponse.json({ error: 'Vul de 6-cijferige verificatiecode in die naar je e-mailadres is gestuurd.' }, { status: 400 })
    }

    const otpCheck = otpStore.verify(email, otpCode)
    if (!otpCheck.valid) {
      return NextResponse.json({ error: otpCheck.reason }, { status: 400 })
    }

    // 1. E-mail en domein controle
    const ownerEmailCheck = await isValidEmailDomain(email?.trim()?.toLowerCase())
    if (!ownerEmailCheck.valid) {
      return NextResponse.json({ error: ownerEmailCheck.reason }, { status: 400 })
    }


    if (employees && Array.isArray(employees)) {
      for (const emp of employees) {
        if (emp.email) {
          const empEmailCheck = await isValidEmailDomain(emp.email.trim().toLowerCase())
          if (!empEmailCheck.valid) {
            return NextResponse.json({ error: `Medewerker '${emp.name}': ${empEmailCheck.reason}` }, { status: 400 })
          }
        }
      }
    }


    // 1. Maak de Admin User aan in Supabase Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { first_name: firstName, last_name: lastName },
    })

    if (authError) {
      console.error('Supabase Auth fout:', authError)
      if ((authError as any).code === 'already_exists') {
        return NextResponse.json({ error: 'Er bestaat al een gebruiker met dit e-mailadres.' }, { status: 400 })
      }
      return NextResponse.json({ error: `Auth fout: ${authError.message}` }, { status: 400 })
    }

    const userId = authData.user.id

    // 2. Maak de Salon aan
    const { data: salonData, error: salonError } = await supabaseAdmin
      .from('salons')
      .insert({
        name: salonName,
        slug: slug.toLowerCase().trim(),
        phone_number: phoneNumber,
        country: country,
        kvk_number: kvkNumber || null
      })
      .select('id')
      .single()

    if (salonError) {
      await supabaseAdmin.auth.admin.deleteUser(userId)
      return NextResponse.json({ error: `Salon fout: ${salonError.message}` }, { status: 400 })
    }

    const salonId = salonData.id

    // 3. Koppel de User als Manager aan de Salon
    const { error: managerError } = await supabaseAdmin
      .from('salon_managers')
      .insert({
        user_id: userId,
        salon_id: salonId,
        role: 'owner'
      })

    if (managerError) {
      return NextResponse.json({ error: `Manager koppeling fout: ${managerError.message}` }, { status: 400 })
    }

    // 4. Voeg medewerkers toe en stuur uitnodigingen via Resend
    if (employees && Array.isArray(employees) && employees.length > 0) {
      const invitations = employees.map((emp: { name: string; email: string }) => ({
        salon_id: salonId,
        name: emp.name,
        email: emp.email.toLowerCase().trim(),
        status: 'pending'
      }))

      // Voeg toe aan database en haal direct de rijen inclusief gegenereerde tokens terug op
      const { data: insertedInvites, error: inviteError } = await supabaseAdmin
        .from('salon_invitations')
        .insert(invitations)
        .select('email, name, token')

      if (inviteError) {
        console.error("Fout bij aanmaken van medewerker uitnodigingen:", inviteError.message)
      } else if (insertedInvites) {
        
        // Loop door alle toegevoegde medewerkers en stuur de mail via Resend
        for (const invite of insertedInvites) {
          try {
            // De link waar de medewerker op gaat klikken om zijn account te activeren
            const inviteLink = `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/invite?token=${invite.token}`

            const fromEmail = process.env.RESEND_FROM_EMAIL || 'barbr.pw <noreply@barbr.pw>'

            const { data: resendData, error: resendError } = await resend.emails.send({
              from: fromEmail,
              to: invite.email,
              subject: `Uitnodiging voor ${salonName}`,
              html: `
                <div style="font-family: sans-serif; padding: 20px; color: #0f172a;">
                  <h2>Hallo ${invite.name},</h2>
                  <p>${firstName} van <strong>${salonName}</strong> heeft je uitgenodigd om als medewerker deel te nemen aan hun online agenda.</p>
                  <p>Klik op de onderstaande knop om de uitnodiging te accepteren en je account aan te maken:</p>
                  <a href="${inviteLink}" style="display: inline-block; background: #0f172a; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; margin-top: 10px;">Uitnodiging Accepteren</a>
                  <p style="font-size: 12px; color: #64748b; margin-top: 20px;">Werkt de knop niet? Kopieer dan deze link in je browser:<br>${inviteLink}</p>
                </div>
              `
            })
            if (resendError) {
              console.error(`Resend fout bij mailen naar ${invite.email}:`, resendError)
            }
          } catch (emailErr) {
            console.error(`Mail sturen naar ${invite.email} mislukt:`, emailErr)
          }
        }

      }
    }

    // 5. Stuur een welkomst- & overzichtsemail naar de salon eigenaar via Resend
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
      const fromEmail = process.env.RESEND_FROM_EMAIL || 'barbr.pw <noreply@barbr.pw>'
      const publicLink = `${baseUrl}/${slug.toLowerCase().trim()}`
      const adminLink = `${baseUrl}/admin`

      await resend.emails.send({
        from: fromEmail,
        to: email.trim().toLowerCase(),
        subject: `Welkom bij Kappers App! ✂️ Jouw salon ${salonName} is klaar`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 40px 20px; color: #0f172a;">
            <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 24px; padding: 36px; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
              <div style="display: inline-block; background: #0f172a; color: #ffffff; font-size: 11px; font-weight: 900; letter-spacing: 0.15em; text-transform: uppercase; padding: 6px 14px; border-radius: 9999px; margin-bottom: 24px;">
                Welkom bij Kappers App
              </div>
              <h1 style="font-size: 26px; font-weight: 900; letter-spacing: -0.03em; margin: 0 0 12px 0; color: #000000; text-transform: uppercase; font-style: italic;">
                Gefeliciteerd, ${firstName}! ✂️
              </h1>
              <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 24px 0;">
                Jouw salon <strong>${salonName}</strong> is succesvol geregistreerd. Je hebt nu direct toegang tot je admin dashboard om je agenda, diensten en team te beheren.
              </p>

              <!-- Salon Details Overzicht -->
              <div style="background-color: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 28px; border: 1px solid #f1f5f9;">
                <h3 style="font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; margin: 0 0 16px 0;">
                  📋 Salon Overzicht
                </h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                  <tr>
                    <td style="padding: 8px 0; color: #64748b; font-weight: 600;">Salon Naam:</td>
                    <td style="padding: 8px 0; color: #0f172a; font-weight: 800; text-align: right;">${salonName}</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; color: #64748b; font-weight: 600; border-top: 1px solid #e2e8f0;">Boekingslink:</td>
                    <td style="padding: 8px 0; color: #0f172a; font-weight: 800; text-align: right; border-top: 1px solid #e2e8f0;">
                      <a href="${publicLink}" style="color: #0f172a; text-decoration: underline;">${publicLink}</a>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; color: #64748b; font-weight: 600; border-top: 1px solid #e2e8f0;">Eigenaar:</td>
                    <td style="padding: 8px 0; color: #0f172a; font-weight: 800; text-align: right; border-top: 1px solid #e2e8f0;">${firstName} ${lastName || ''}</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; color: #64748b; font-weight: 600; border-top: 1px solid #e2e8f0;">E-mailadres:</td>
                    <td style="padding: 8px 0; color: #0f172a; font-weight: 800; text-align: right; border-top: 1px solid #e2e8f0;">${email}</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; color: #64748b; font-weight: 600; border-top: 1px solid #e2e8f0;">Telefoonnummer:</td>
                    <td style="padding: 8px 0; color: #0f172a; font-weight: 800; text-align: right; border-top: 1px solid #e2e8f0;">${phoneNumber || 'Niet opgegeven'}</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; color: #64748b; font-weight: 600; border-top: 1px solid #e2e8f0;">KVK Nummer:</td>
                    <td style="padding: 8px 0; color: #0f172a; font-weight: 800; text-align: right; border-top: 1px solid #e2e8f0;">${kvkNumber || 'Niet opgegeven'}</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; color: #64748b; font-weight: 600; border-top: 1px solid #e2e8f0;">Genodigde Teamleden:</td>
                    <td style="padding: 8px 0; color: #0f172a; font-weight: 800; text-align: right; border-top: 1px solid #e2e8f0;">${employees?.length || 0} medewerker(s)</td>
                  </tr>
                </table>
              </div>

              <!-- Action Button -->
              <div style="margin-bottom: 28px;">
                <a href="${adminLink}" style="display: inline-block; background: #000000; color: #ffffff; padding: 14px 28px; border-radius: 16px; font-weight: 900; font-size: 11px; text-transform: uppercase; letter-spacing: 0.15em; text-decoration: none;">
                  Naar Admin Dashboard →
                </a>
              </div>

              <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 28px 0 20px 0;" />
              <p style="font-size: 11px; color: #94a3b8; line-height: 1.5; margin: 0;">
                Deel je unieke boekingslink met je klanten:<br />
                <a href="${publicLink}" style="color: #64748b; word-break: break-all;">${publicLink}</a>
              </p>
            </div>
          </div>
        `
      })
    } catch (ownerEmailErr) {
      console.error('Welkomstmail sturen naar eigenaar mislukt:', ownerEmailErr)
    }

    return NextResponse.json({ success: true, salonId }, { status: 200 })

  } catch (err: any) {
    return NextResponse.json({ error: `Serverfout: ${err.message}` }, { status: 500 })
  }
}