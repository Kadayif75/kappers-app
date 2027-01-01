import { isPlatformId, platformAdminContext } from '../../../platformData'

const pageSize = 500
const maxRows = 10_000
const exportTables = {
  employees: 'id,name,email,phone,is_active,shown_on_page,start_time,end_time,working_days,slot_duration',
  services: 'id,name,description,duration,price,active,employee_ids',
  bookings: 'id,employee_id,customer_name,customer_email,booking_time,status,service_names,service_ids,total_price,total_duration,notes',
  kapper_cash_entries: 'id,kind,amount_cents,payment_method,description,occurred_on',
} as const

export async function GET(_: Request, { params }: { params: Promise<{ salonId: string }> }) {
  const { db, actorId } = await platformAdminContext()
  const { salonId } = await params
  if (!isPlatformId(salonId)) return new Response(null, { status: 404 })
  try {
    const [salon, preferences, widget] = await Promise.all([
      db.from('salons').select('id,name,slug,phone_number,country,kvk_number,platform_archived_at').eq('id', salonId).maybeSingle().throwOnError(),
      db.from('salon_preferences').select('address,intro,opening_hours,rules,closures,email').eq('salon_id', salonId).maybeSingle().throwOnError(),
      db.from('salon_embed_policies').select('origins').eq('salon_id', salonId).maybeSingle().throwOnError(),
    ])
    if (!salon.data) return new Response(null, { status: 404 })
    const entries = await Promise.all(Object.entries(exportTables).map(async ([table, columns]) => {
      const rows: unknown[] = []
      for (let offset = 0; offset <= maxRows; offset += pageSize) {
        const { data } = await db.from(table).select(columns).eq('salon_id', salonId).order('id')
          .range(offset, offset + pageSize - 1).throwOnError()
        rows.push(...data)
        if (rows.length > maxRows) throw new RangeError()
        if (data.length < pageSize) break
      }
      return [table, rows] as const
    }))
    await db.from('barbr_platform_activity').insert({
      actor_id: actorId, action: 'salon_exported', target_kind: 'salon', target_id: salonId, outcome: 'succeeded',
    }).throwOnError()
    return Response.json({ exportedAt: new Date().toISOString(), salon: salon.data,
      preferences: preferences.data, widget: widget.data, ...Object.fromEntries(entries) }, {
      headers: { 'Content-Disposition': 'attachment; filename="barbr-salon-' + salonId + '.json"', 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    return Response.json({ error: error instanceof RangeError
      ? 'Deze vestiging bevat te veel records voor één download.' : 'De export kon niet worden gemaakt.' },
    { status: error instanceof RangeError ? 413 : 503 })
  }
}
