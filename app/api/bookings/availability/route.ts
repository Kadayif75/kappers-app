import { readApiJson } from '@/lib/apiRequestPolicy'
import { readSchedule, validChoice } from '@/lib/bookingSchedule'
import { limitPublicRequest } from '@/lib/publicRequestLimit'
import { bookingCopy } from '@/lib/bookingCopy'
import { requestLanguage } from '@/lib/language'

export async function POST(request: Request) {
  const copy = bookingCopy[requestLanguage(request)]
  const choice = await readApiJson(request)
  if (!validChoice(choice)) return Response.json({ error: copy.invalidSelection }, { status: 400 })
  const limited = await limitPublicRequest(request, 'availability', 120, 60)
  if (limited) return limited
  try {
    const schedule = await readSchedule(choice)
    if (!schedule) return Response.json({ error: copy.invalidSelection }, { status: 409 })
    return Response.json({ slots: schedule.slots })
  } catch {
    return Response.json({ error: copy.timesError }, { status: 503 })
  }
}
