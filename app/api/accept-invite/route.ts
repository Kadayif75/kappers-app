import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Supabase configuratiefout: URL of service role key ontbreekt.')
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  })
}

// GET: Haal uitnodiging op via token (veilig server-side via admin client)
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const token = searchParams.get('token')

    if (!token) {
      return NextResponse.json({ error: 'Geen token opgegeven.' }, { status: 400 })
    }

    const supabaseAdmin = getAdminClient()

    const { data: invitation, error } = await supabaseAdmin
      .from('salon_invitations')
      .select('id, name, email, salon_id, status')
      .eq('token', token)
      .eq('status', 'pending')
      .single()

    if (error || !invitation) {
      return NextResponse.json({ error: 'Deze uitnodiging is ongeldig, verlopen of al geaccepteerd.' }, { status: 404 })
    }

    return NextResponse.json({ success: true, invitation })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// POST: Accepteer uitnodiging, maak auth user aan, update status en voeg toe aan employees
export async function POST(request: Request) {
  try {
    const { token, password } = await request.json()

    if (!token || !password) {
      return NextResponse.json({ error: 'Token en wachtwoord zijn verplicht.' }, { status: 400 })
    }

    if (password.length < 6) {
      return NextResponse.json({ error: 'Wachtwoord moet minimaal 6 tekens bevatten.' }, { status: 400 })
    }

    const supabaseAdmin = getAdminClient()

    // 1. Zoek uitnodiging
    const { data: invitation, error: inviteFetchError } = await supabaseAdmin
      .from('salon_invitations')
      .select('*')
      .eq('token', token)
      .eq('status', 'pending')
      .single()

    if (inviteFetchError || !invitation) {
      return NextResponse.json({ error: 'Uitnodiging niet gevonden of al geaccepteerd.' }, { status: 400 })
    }

    // 2. Maak de Auth User aan via Supabase Admin (met automatische email verificatie)
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: invitation.email,
      password: password,
      email_confirm: true,
      user_metadata: {
        first_name: invitation.name,
        role: 'employee'
      }
    })

    let userId = authData?.user?.id

    if (authError) {
      // Als de gebruiker al bestaat in Supabase Auth, update dan het wachtwoord
      if (
        (authError as any).code === 'email_exists' || 
        authError.message?.toLowerCase().includes('already exists') || 
        authError.message?.toLowerCase().includes('already been registered')
      ) {
        const { data: usersData } = await supabaseAdmin.auth.admin.listUsers()
        const existingUser = usersData?.users?.find(u => u.email?.toLowerCase() === invitation.email?.toLowerCase())
        if (existingUser) {
          userId = existingUser.id
          await supabaseAdmin.auth.admin.updateUserById(userId, {
            password: password,
            email_confirm: true,
            user_metadata: {
              first_name: invitation.name,
              role: 'employee'
            }
          })
        } else {
          return NextResponse.json({ error: `Auth fout: ${authError.message}` }, { status: 400 })
        }
      } else {
        return NextResponse.json({ error: `Auth fout: ${authError.message}` }, { status: 400 })
      }
    }

    if (!userId) {
      return NextResponse.json({ error: 'Kon geen gebruikersaccount aanmaken.' }, { status: 500 })
    }

    // 3. Markeer uitnodiging als geaccepteerd
    const { error: inviteUpdateError } = await supabaseAdmin
      .from('salon_invitations')
      .update({ status: 'accepted' })
      .eq('id', invitation.id)

    if (inviteUpdateError) {
      console.error('Fout bij bijwerken uitnodiging status:', inviteUpdateError.message)
    }

    // 4. Maak de werknemer aan in de employees tabel
    let targetSalonId = invitation.salon_id
    if (!targetSalonId || targetSalonId === 'demo-salon-id') {
      const { data: firstSalon } = await supabaseAdmin.from('salons').select('id').limit(1).maybeSingle()
      if (firstSalon) {
        targetSalonId = firstSalon.id
      }
    }

    const { data: existingEmp } = await supabaseAdmin
      .from('employees')
      .select('id')
      .eq('salon_id', targetSalonId)
      .eq('user_id', userId)
      .maybeSingle()

    if (!existingEmp) {
      const { error: empError } = await supabaseAdmin
        .from('employees')
        .insert([
          {
            user_id: userId,
            name: invitation.name,
            salon_id: targetSalonId,
            start_time: '09:00',
            end_time: '18:00',
            slot_duration: 30,
            working_days: [1, 2, 3, 4, 5],
            is_active: true
          }
        ])

      if (empError) {
        return NextResponse.json({ error: `Medewerker toevoegen mislukt: ${empError.message}` }, { status: 500 })
      }
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error('Accept invite error:', err)
    return NextResponse.json({ error: err.message || 'Er is een onbekende fout opgetreden.' }, { status: 500 })
  }
}
