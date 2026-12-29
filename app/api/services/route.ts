import { readApiJson } from '@/lib/apiRequestPolicy'
import { readCatalog, serviceFields as columns } from '@/lib/supabase/reads'
import { isId, managerFor } from '../employees/manager'
import { isMoney, isServiceName, isPlainText } from '@/lib/inputValidation'

export async function GET(request: Request) {
  const access = await managerFor(new URL(request.url).searchParams.get('salon_id'))
  if (access instanceof Response) return access
  const { db, salonId } = access
  try {
    const catalog = await readCatalog(db, salonId)
    return Response.json({ success: true, ...catalog })
  } catch {
    return Response.json({ error: 'Behandelingen ophalen is mislukt.' }, { status: 500 })
  }
}

async function save(request: Request, creating: boolean) {
  const body = await readApiJson(request)
  const access = await managerFor(body?.salon_id)
  if (access instanceof Response) return access
  const { db, salonId } = access
  const { id, name, price, duration, description, active, reminder_days, employee_ids } = body

  if ((!creating && !isId(id)) || !isServiceName(name) ||
    !isMoney(price) || !Number.isInteger(duration) || duration < 1 || duration > 1440 ||
    !isPlainText(description, 2000, true) || typeof active !== 'boolean' ||
    !Number.isInteger(reminder_days) || reminder_days < 0 || reminder_days > 365 ||
    !Array.isArray(employee_ids) || employee_ids.length > 100 || new Set(employee_ids).size !== employee_ids.length ||
    !employee_ids.every(isId)) {
    return Response.json({ error: 'Controleer de behandelgegevens.' }, { status: 400 })
  }

  if (employee_ids.length) {
    const { data, error } = await db.from('employees').select('id')
      .eq('salon_id', salonId).in('id', employee_ids)
    if (error || data.length !== employee_ids.length) {
      return Response.json({ error: 'Controleer de geselecteerde medewerkers.' }, { status: 400 })
    }
  }

  const values = { name: name.trim(), price, duration, description, active, reminder_days, employee_ids }
  const query = creating
    ? db.from('services').insert({ ...values, salon_id: salonId })
    : db.from('services').update(values).eq('salon_id', salonId).eq('id', id)
  const { data: service, error } = await query.select(columns).single()
  if (error) return Response.json({ error: 'Behandeling opslaan is mislukt.' }, { status: 409 })
  return Response.json({ success: true, service })
}

export function POST(request: Request) {
  return save(request, true)
}

export function PUT(request: Request) {
  return save(request, false)
}

export async function DELETE(request: Request) {
  const body = await readApiJson(request)
  const access = await managerFor(body?.salon_id)
  if (access instanceof Response) return access
  if (!isId(body.id)) return Response.json({ error: 'Ongeldige behandeling.' }, { status: 400 })
  const { error } = await access.db.from('services').delete()
    .eq('id', body.id).eq('salon_id', access.salonId).select('id').single()
  if (error) return Response.json({ error: 'Behandeling verwijderen is mislukt.' }, { status: 409 })
  return Response.json({ success: true })
}
