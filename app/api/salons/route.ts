import { readApiJson } from '@/lib/apiRequestPolicy'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import type { Closure } from '@/lib/salonSettings'
import { salonDay, salonMinute } from '@/app/admin/agenda/agendaDate'
import { isClosed } from '@/lib/bookingSchedule'
import { publicBookingAccess } from '@/lib/publicBookingAccess'
import { isId } from '@/lib/inputValidation'
import { employeePhotoUrl } from '@/lib/employeePhoto'
import { widgetAppearanceColumns, type WidgetAppearance } from '@/lib/widgetAppearance'

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams
    const slug = params.get('slug')
    const salonId = params.get('salonId')
    if (salonId !== null && !isId(salonId)) {
      return Response.json({ error: 'Salon niet gevonden.' }, { status: 404 })
    }
    const db = createAdminClient()
    const salons = db.from('salons').select('id,name,slug')
    if (!slug && !salonId) {
      const { data } = await salons.is('platform_archived_at', null).order('name').throwOnError()
      return Response.json({ success: true, salons: data })
    }

    let { data: salon } = await (salonId ? salons.eq('id', salonId) : salons.eq('slug', slug))
      .maybeSingle().throwOnError()
    if (!salon && !salonId) {
      const { data: previousUrl, error } = await db.from('salon_urls')
        .select('salon_id').eq('slug', slug).maybeSingle()
      if (error && error.code !== 'PGRST205') throw error
      if (previousUrl?.salon_id) {
        const result = await db.from('salons').select('id,name,slug')
          .eq('id', previousUrl.salon_id).maybeSingle().throwOnError()
        salon = result.data
      }
    }
    if (!salon) return Response.json({ error: 'Salon niet gevonden.' }, { status: 404 })

    const [services, employees, settings, reviews, allowed, appearance] = await Promise.all([
      db.from('services').select('id,name,description,duration,price,employee_ids')
        .eq('salon_id', salon.id).eq('active', true).order('name').throwOnError(),
      db.from('employees').select('id,name,specialty,photo_version,working_days')
        .eq('salon_id', salon.id).eq('is_active', true).eq('shown_on_page', true).order('name').throwOnError(),
      db.from('salon_preferences').select('opening_hours,closures,address,intro')
        .eq('salon_id', salon.id).single().throwOnError(),
      db.from('kapper_reviews').select('id,name:author,barber,rating,text:body')
        .eq('salon_id', salon.id).eq('published', true).order('created_at', { ascending: false }).throwOnError(),
      publicBookingAccess(db, salon.id),
      params.get('widget') === '1' ? db.from('salon_widget_appearance').select(widgetAppearanceColumns)
        .eq('salon_id', salon.id).maybeSingle<WidgetAppearance>() : null,
    ])
    const now = new Date()
    const date = salonDay(now)
    const minute = salonMinute(now)
    const closures: Closure[] = settings.data.closures ?? []
    const messages = closures.filter(item => item.message && isClosed([item], date, minute, minute + 1))
      .map(item => item.message)
    const treatments = services.data.map(({ employee_ids, ...service }) => ({
      ...service,
      employees: employees.data.filter(person => !employee_ids?.length || employee_ids.includes(person.id))
        .map(person => person.id),
    }))

    return Response.json({
      success: true, salon: { ...salon, address: settings.data.address, intro: settings.data.intro },
      services: treatments, employees: employees.data.map(({ photo_version, ...employee }) => ({
        ...employee, photo: employeePhotoUrl(employee.id, photo_version),
      })), reviews: reviews.data,
      hours: settings.data.opening_hours, messages, ...allowed,
      ...(appearance && { widgetAppearance: appearance.data }),
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch {
    return Response.json({ error: 'De salongegevens konden niet worden geladen.' }, { status: 503 })
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get('salon_id')
  const body = await readApiJson(request)
  if (!id || typeof body?.name !== 'string' || !body.name.trim()) {
    return Response.json({ error: 'Bevestig de naam van de salon.' }, { status: 400 })
  }
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return Response.json({ error: 'Log opnieuw in.' }, { status: 401 })

  const { data, error } = await db.rpc('delete_owned_salon', { p_salon: id, p_name: body.name })
  if (error || data !== true) return Response.json({ error: 'Deze salon kon niet worden verwijderd.' }, { status: 403 })
  return Response.json({ success: true })
}
