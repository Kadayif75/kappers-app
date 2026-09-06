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

async function broadcastEvent(supabaseAdmin: any, event: string, payload: any) {
  try {
    const channel = supabaseAdmin.channel('global-app-events')
    await channel.subscribe()
    await channel.send({
      type: 'broadcast',
      event: event,
      payload: payload
    })
    supabaseAdmin.removeChannel(channel)
  } catch (err) {
    console.error('Broadcast event fout:', err)
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const salonIdParam = searchParams.get('salon_id')
    const employeeIdParam = searchParams.get('employee_id')

    const supabaseAdmin = getAdminClient()
    const targetSalonId = await resolveSalonId(supabaseAdmin, salonIdParam)

    let query = supabaseAdmin
      .from('bookings')
      .select(`
        *,
        employees ( name )
      `)
      .order('booking_time', { ascending: true })

    if (targetSalonId) {
      query = query.eq('salon_id', targetSalonId)
    }

    if (employeeIdParam) {
      query = query.eq('employee_id', employeeIdParam)
    }

    const { data, error } = await query

    if (error) {
      console.error('Fout bij ophalen boekingen via server route:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, bookings: data || [] })
  } catch (err: any) {
    console.error('Fout in API bookings GET:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const {
      customer_name,
      customer_email,
      booking_time,
      salon_id,
      employee_id,
      status = 'confirmed',
      service_names,
      total_price,
      total_duration,
      notes
    } = body

    if (!customer_name || !customer_email || !booking_time || !employee_id) {
      return NextResponse.json({ error: 'Ontbrekende verplichte boekingsgegevens' }, { status: 400 })
    }

    const supabaseAdmin = getAdminClient()
    const targetSalonId = await resolveSalonId(supabaseAdmin, salon_id)

    // STRICTE OVERLAP CHECK (VOORKOM DUBBELE BOEKINGEN OP DEZELFDE KAPPER)
    const newStart = new Date(booking_time).getTime()
    const newDurationMs = Number(total_duration || 30) * 60 * 1000
    const newEnd = newStart + newDurationMs

    const dayStart = new Date(booking_time)
    dayStart.setHours(0, 0, 0, 0)
    const dayEnd = new Date(booking_time)
    dayEnd.setHours(23, 59, 59, 999)

    const { data: existingBookings } = await supabaseAdmin
      .from('bookings')
      .select('booking_time, total_duration')
      .eq('employee_id', employee_id)
      .eq('status', 'confirmed')
      .gte('booking_time', dayStart.toISOString())
      .lte('booking_time', dayEnd.toISOString())

    if (existingBookings && existingBookings.length > 0) {
      const hasConflict = existingBookings.some(b => {
        const existStart = new Date(b.booking_time).getTime()
        const existEnd = existStart + Number(b.total_duration || 30) * 60 * 1000
        return newStart < existEnd && newEnd > existStart
      })

      if (hasConflict) {
        return NextResponse.json(
          { error: 'Deze kapper heeft al een afspraak op dit tijdstip. Kies a.u.b. een ander tijdstip.' },
          { status: 409 }
        )
      }
    }

    const { data, error } = await supabaseAdmin
      .from('bookings')
      .insert([
        {
          customer_name,
          customer_email,
          booking_time,
          salon_id: targetSalonId,
          employee_id,
          status,
          service_names,
          total_price: Number(total_price || 0),
          total_duration: Number(total_duration || 0),
          notes
        }
      ])
      .select()
      .single()

    if (error) {
      console.error('Fout bij aanmaken boeking via server route:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Realtime broadcast verzenden
    await broadcastEvent(supabaseAdmin, 'booking_created', data)

    return NextResponse.json({ success: true, booking: data })
  } catch (err: any) {
    console.error('Fout in API bookings POST:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json()
    const { id, ...updates } = body

    if (!id) {
      return NextResponse.json({ error: 'Geen boeking ID opgegeven' }, { status: 400 })
    }

    const supabaseAdmin = getAdminClient()
    const { data, error } = await supabaseAdmin
      .from('bookings')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Fout bij bijwerken boeking via server route:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    await broadcastEvent(supabaseAdmin, 'booking_updated', data)

    return NextResponse.json({ success: true, booking: data })
  } catch (err: any) {
    console.error('Fout in API bookings PUT:', err)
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
    const { error } = await supabaseAdmin.from('bookings').delete().eq('id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    await broadcastEvent(supabaseAdmin, 'booking_deleted', { id })

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
