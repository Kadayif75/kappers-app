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

    let query = supabaseAdmin.from('services').select('*').order('created_at', { ascending: true })
    if (targetSalonId) {
      query = query.eq('salon_id', targetSalonId)
    }

    const { data, error } = await query

    if (error) {
      console.error('Fout bij ophalen diensten via server route:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, services: data || [] })
  } catch (err: any) {
    console.error('Fout in API services GET:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { name, price, duration, salon_id } = await request.json()

    if (!name || price === undefined || duration === undefined) {
      return NextResponse.json({ error: 'Ontbrekende gegevens' }, { status: 400 })
    }

    const supabaseAdmin = getAdminClient()
    const targetSalonId = await resolveSalonId(supabaseAdmin, salon_id)

    const { data, error } = await supabaseAdmin
      .from('services')
      .insert([{
        name,
        price: Number(price),
        duration: Number(duration),
        salon_id: targetSalonId
      }])
      .select()
      .single()

    if (error) {
      console.error('Fout bij toevoegen dienst via server route:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, service: data })
  } catch (err: any) {
    console.error('Fout in API services POST:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  try {
    const { id, name, price, duration } = await request.json()

    if (!id || !name || price === undefined || duration === undefined) {
      return NextResponse.json({ error: 'Ontbrekende gegevens voor update' }, { status: 400 })
    }

    const supabaseAdmin = getAdminClient()
    const { data, error } = await supabaseAdmin
      .from('services')
      .update({
        name,
        price: Number(price),
        duration: Number(duration)
      })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Fout bij bijwerken dienst via server route:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, service: data })
  } catch (err: any) {
    console.error('Fout in API services PUT:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const { id } = await request.json()
    if (!id) {
      return NextResponse.json({ error: 'Geen ID opgegeven' }, { status: 400 })
    }

    const supabaseAdmin = getAdminClient()
    const { error } = await supabaseAdmin.from('services').delete().eq('id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
