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

    return NextResponse.json({ success: true, salonId }, { status: 200 })

  } catch (err: any) {
    return NextResponse.json({ error: `Serverfout: ${err.message}` }, { status: 500 })
  }
}