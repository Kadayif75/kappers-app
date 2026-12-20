import { readSchedule, validChoice } from '@/lib/bookingSchedule'
import { limitPublicRequest } from '@/lib/publicRequestLimit'

export async function POST(request: Request) {
  const choice = await request.json().catch(() => null)
  if (!validChoice(choice)) return Response.json({ error: 'Ongeldige selectie.' }, { status: 400 })
  const limited = await limitPublicRequest(request, 'availability', 120, 60)
  if (limited) return limited
  try {
    const schedule = await readSchedule(choice)
    if (!schedule) return Response.json({ error: 'Selecteer opnieuw je behandeling en kapper.' }, { status: 409 })
    return Response.json({ slots: schedule.slots })
  } catch {
    return Response.json({ error: 'De beschikbare tijden konden niet worden geladen.' }, { status: 503 })
  }
}
