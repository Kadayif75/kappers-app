import { readApiJson } from '@/lib/apiRequestPolicy'
import { createAdminClient } from '@/lib/supabase/admin'
import { invitationFields, profileFields, readTeam } from '@/lib/supabase/reads'
import { isId, managerFor } from './manager'
import { canReceiveEmail } from '@/lib/emailValidation'
import { isName, isPlainText } from '@/lib/inputValidation'
import { validateContactPhone } from '@/lib/phoneValidation'

const timeFormat = /^([01]\d|2[0-3]):[0-5]\d$/

function validPortrait(photo: unknown) {
  if (typeof photo !== 'string' || photo.length > 700000) return false
  const image = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(photo)
  if (!image) return false
  const data = Buffer.from(image[2], 'base64')
  if (image[1] === 'jpeg') return data[0] === 255 && data[1] === 216 && data[2] === 255
  return data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP'
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const access = await managerFor(query.get('salon_id'))
  if (access instanceof Response) return access
  const { db, salonId } = access
  const fullProfile = query.get('details') === 'team'
  try {
    const team = await readTeam(db, salonId, fullProfile)
    return Response.json({ success: true, ...team })
  } catch {
    return Response.json({ error: 'Het team kon niet worden geladen.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const body = await readApiJson(request)
  const access = await managerFor(body?.salon_id)
  if (access instanceof Response) return access
  const { salonId } = access
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!isName(name) || (body.email != null && typeof body.email !== 'string') || (email && !await canReceiveEmail(email))) {
    return Response.json({ error: 'Controleer de naam en het e-mailadres.' }, { status: 400 })
  }

  if (body.type === 'employee') {
    const { data: employee, error } = await createAdminClient().from('employees')
      .insert({ name, email: email || null, salon_id: salonId }).select(profileFields).single()
    if (error) return Response.json({ error: error.code === 'PZ001' ? error.message : 'Medewerker toevoegen is mislukt.' }, { status: 409 })
    return Response.json({ success: true, employee })
  }

  if (!email || body.type !== 'invitation') {
    return Response.json({ error: 'Vul een e-mailadres in voor de uitnodiging.' }, { status: 400 })
  }
  // Only the mail sender may retrieve the database-generated acceptance token.
  const { data: invitation, error } = await createAdminClient().from('salon_invitations')
    .insert({ name, email, salon_id: salonId, status: 'pending' }).select(invitationFields).single()
  if (error) {
    const message = error.code === 'PZ001' ? error.message : error.code === '23505'
      ? 'Er staat al een uitnodiging open voor dit e-mailadres.'
      : 'Uitnodiging opslaan is mislukt.'
    return Response.json({ error: message }, { status: 409 })
  }
  return Response.json({ success: true, invitation })
}

export async function PUT(request: Request) {
  const body = await readApiJson(request)
  const access = await managerFor(body?.salon_id)
  if (access instanceof Response) return access
  const { id, name, email, phone, specialty, experience, photo, shown_on_page,
    is_active, start_time, end_time, slot_duration, working_days } = body
  if (!isId(id) || !isName(name) ||
    typeof email !== 'string' || !isPlainText(phone, 40) || !isPlainText(specialty, 150) ||
    (experience !== null && (!Number.isInteger(experience) || experience < 0 || experience > 100)) ||
    typeof is_active !== 'boolean' || typeof shown_on_page !== 'boolean' ||
    typeof start_time !== 'string' || typeof end_time !== 'string' ||
    !timeFormat.test(start_time) || !timeFormat.test(end_time) || start_time >= end_time ||
    !Number.isInteger(slot_duration) || slot_duration < 1 || slot_duration > 1440 ||
    !Array.isArray(working_days) || working_days.length > 7 || new Set(working_days).size !== working_days.length ||
    !working_days.every(day => Number.isInteger(day) && day >= 0 && day <= 6)) {
    return Response.json({ error: 'Controleer de profielgegevens en werktijden.' }, { status: 400 })
  }
  const formattedPhone = phone.trim() ? validateContactPhone(phone) : null
  if (formattedPhone && !formattedPhone.valid) return Response.json({ error: 'Controleer het telefoonnummer. Gebruik voor buitenlandse nummers de landcode.' }, { status: 400 })
  const address = email.trim().toLowerCase()
  if (address && !await canReceiveEmail(address)) return Response.json({ error: 'Gebruik een geldig e-mailadres zonder tijdelijke inbox.' }, { status: 400 })
  if (photo !== null && !validPortrait(photo)) {
    return Response.json({ error: 'De portretfoto is te groot of ongeldig.' }, { status: 400 })
  }

  const { data: employee, error } = await createAdminClient().from('employees')
    .update({
      name: name.trim(), email: address || null, phone: formattedPhone?.formatted ?? '', specialty: specialty.trim(), experience, photo, shown_on_page,
      is_active, start_time, end_time, slot_duration, working_days,
    })
    .eq('id', id).eq('salon_id', access.salonId).select(profileFields).single()
  if (error) return Response.json({ error: error.code === 'PZ001' ? error.message : 'Medewerker opslaan is mislukt.' }, { status: 409 })
  return Response.json({ success: true, employee })
}

export async function DELETE(request: Request) {
  const body = await readApiJson(request)
  const access = await managerFor(body?.salon_id)
  if (access instanceof Response) return access
  if (!isId(body.id) || !['invitation', 'employee'].includes(body.type)) {
    return Response.json({ error: 'Ongeldige medewerker of uitnodiging.' }, { status: 400 })
  }
  const query = body.type === 'invitation'
    ? access.db.from('salon_invitations').delete().eq('status', 'pending')
    : createAdminClient().from('employees').delete()
  const { error } = await query.eq('id', body.id).eq('salon_id', access.salonId).select('id').single()
  if (error) return Response.json({ error: 'Verwijderen is mislukt.' }, { status: 409 })
  return Response.json({ success: true })
}
