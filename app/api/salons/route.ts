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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const slug = searchParams.get('slug')

    const supabaseAdmin = getAdminClient()

    if (slug) {
      // Haal specifieke salon op via slug
      const { data: salon, error: salonError } = await supabaseAdmin
        .from('salons')
        .select('*')
        .eq('slug', slug)
        .maybeSingle()

      if (salonError || !salon) {
        return NextResponse.json({ error: 'Salon niet gevonden' }, { status: 404 })
      }

      // Haal bijbehorende diensten en actieve medewerkers op
      const [servRes, empRes] = await Promise.all([
        supabaseAdmin.from('services').select('*').eq('salon_id', salon.id).order('created_at', { ascending: true }),
        supabaseAdmin.from('employees').select('*').eq('salon_id', salon.id).eq('is_active', true).order('created_at', { ascending: true })
      ])

      return NextResponse.json({
        success: true,
        salon,
        services: servRes.data || [],
        employees: empRes.data || []
      })
    }

    // Haal alle salons op voor de hoofdpagina
    const { data: salons, error } = await supabaseAdmin
      .from('salons')
      .select('*')
      .order('created_at', { ascending: true })

    if (error) {
      console.error('Fout bij ophalen salons via admin route:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, salons: salons || [] })
  } catch (err: any) {
    console.error('Fout in API salons GET:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
