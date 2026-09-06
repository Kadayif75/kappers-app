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

async function resolveSalonId(supabaseAdmin: any, requestedSalonId?: string | null) {
  let targetSalonId = requestedSalonId
  if (!targetSalonId || targetSalonId === 'demo-salon-id') {
    const { data: firstSalon } = await supabaseAdmin.from('salons').select('id').limit(1).maybeSingle()
    if (firstSalon) {
      targetSalonId = firstSalon.id
    }
  }
  return targetSalonId
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const salonIdParam = searchParams.get('salon_id')

    const supabaseAdmin = getAdminClient()
    const targetSalonId = await resolveSalonId(supabaseAdmin, salonIdParam)

    // 1. Haal alle medewerkers op
    let empQuery = supabaseAdmin.from('employees').select('*').order('created_at', { ascending: true })
    if (targetSalonId) {
      empQuery = empQuery.eq('salon_id', targetSalonId)
    }
    const { data: employees, error: empError } = await empQuery

    if (empError) {
      console.error('Fout bij ophalen medewerkers via server route:', empError)
      return NextResponse.json({ error: empError.message }, { status: 500 })
    }

    // 2. Haal alle openstaande uitnodigingen op
    let inviteQuery = supabaseAdmin
      .from('salon_invitations')
      .select('id, name, email, status, salon_id')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })

    if (targetSalonId) {
      inviteQuery = inviteQuery.eq('salon_id', targetSalonId)
    }
    const { data: invitations, error: inviteError } = await inviteQuery

    if (inviteError) {
      console.error('Fout bij ophalen uitnodigingen via server route:', inviteError)
      return NextResponse.json({ error: inviteError.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      employees: employees || [],
      invitations: invitations || []
    })
  } catch (err: any) {
    console.error('Fout in API employees GET:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { salon_id, email, name, token } = body

    if (!email || !name || !token) {
      return NextResponse.json({ error: 'Ontbrekende gegevens voor uitnodiging' }, { status: 400 })
    }

    const supabaseAdmin = getAdminClient()
    const targetSalonId = await resolveSalonId(supabaseAdmin, salon_id)

    // Maak uitnodiging in DB aan via Admin Client (bypasst RLS)
    const { data, error } = await supabaseAdmin
      .from('salon_invitations')
      .insert([
        {
          salon_id: targetSalonId,
          email: email.trim().toLowerCase(),
          name: name,
          token: token,
          status: 'pending'
        }
      ])
      .select()
      .single()

    if (error) {
      console.error('Fout bij opslaan uitnodiging in DB:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, invitation: data })
  } catch (err: any) {
    console.error('Fout in API employees POST:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json()
    const { id, name, start_time, end_time, slot_duration, working_days, is_active } = body

    if (!id) {
      return NextResponse.json({ error: 'Geen medewerker ID opgegeven' }, { status: 400 })
    }

    const supabaseAdmin = getAdminClient()
    const { data, error } = await supabaseAdmin
      .from('employees')
      .update({
        name,
        start_time,
        end_time,
        slot_duration: Number(slot_duration),
        working_days,
        is_active
      })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Fout bij bijwerken medewerker:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, employee: data })
  } catch (err: any) {
    console.error('Fout in API employees PUT:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const { id, type } = await request.json()
    if (!id) {
      return NextResponse.json({ error: 'Geen ID opgegeven' }, { status: 400 })
    }

    const supabaseAdmin = getAdminClient()

    if (type === 'invitation') {
      const { error } = await supabaseAdmin.from('salon_invitations').delete().eq('id', id)
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    } else {
      const { error } = await supabaseAdmin.from('employees').delete().eq('id', id)
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
