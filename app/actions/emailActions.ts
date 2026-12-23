import 'server-only'
import { isEmail, mailConfig, sendMail, type Message } from '@/lib/mail'
import type { EmailPreference } from '@/lib/salonSettings'
import { createAdminClient } from '@/lib/supabase/admin'

type Booking = {
  id: string | number
  salon_id: string
  customer_name: string
  customer_email: string | null
  service_names: string | null
  booking_time: string
  employees: { name: string } | { name: string }[] | null
  notes: string | null
}

type Change = { event: 'new'; cancelPath: string } | { event: 'cancel' } | { event: 'moved'; previous: string }

const date = new Intl.DateTimeFormat('nl-NL', {
  timeZone: 'Europe/Amsterdam', dateStyle: 'full', timeStyle: 'short',
})

async function notifyManagers(salonId: string, message: Omit<Message, 'to'>) {
  const db = createAdminClient()
  const { data: managers } = await db.from('salon_managers').select('user_id').eq('salon_id', salonId)
  if (!managers?.length) return false
  const recipients = await Promise.all(managers.map(async manager => {
    const { data: { user } } = await db.auth.admin.getUserById(manager.user_id)
    return user?.email_confirmed_at ? user.email : null
  }))
  const emails = [...new Set(recipients.filter(isEmail))]
  if (!emails.length) return false
  return sendMail(emails.map(to => ({ ...message, to })))
}

// Only call after a successful database mutation. Mail failure must not undo the appointment.
export async function notifyBooking(booking: Booking, change: Change) {
  if (!mailConfig()) return false
  try {
    const db = createAdminClient()
    const [shop, preferences] = await Promise.all([
      db.from('salons').select('name').eq('id', booking.salon_id).single(),
      db.from('salon_preferences').select('email,address').eq('salon_id', booking.salon_id).single(),
    ])
    if (!shop.data) return false
    const name = shop.data.name
    const settings: EmailPreference | undefined = preferences.data?.email
    const employee = Array.isArray(booking.employees) ? booking.employees[0] : booking.employees
    const details: [string, string][] = []
    if (change.event === 'moved') details.push(['Oude afspraak', date.format(new Date(change.previous))])
    details.push([change.event === 'moved' ? 'Nieuwe afspraak' : 'Datum en tijd', date.format(new Date(booking.booking_time))])
    if (booking.service_names) details.push(['Behandeling', booking.service_names])
    if (employee?.name) details.push(['Medewerker', employee.name])
    if (preferences.data?.address) details.push(['Adres', preferences.data.address])

    const label = { new: 'Nieuwe afspraak', cancel: 'Afspraak geannuleerd', moved: 'Afspraak verzet' }[change.event]
    const state = { new: 'bevestigd', cancel: 'geannuleerd', moved: 'verzet' }[change.event]
    const customerTitle = change.event === 'new' ? 'Afspraak bevestigd' : label
    const customer = booking.customer_email && isEmail(booking.customer_email)
      ? sendMail({
        to: booking.customer_email, subject: `Je afspraak bij ${name} is ${state}`,
        title: customerTitle, greeting: `Hallo ${booking.customer_name},`, description: `Je afspraak bij ${name} is ${state}.`,
        details: change.event === 'new' && booking.notes ? [...details, ['Jouw opmerking', booking.notes]] : details,
        action: change.event === 'new' ? { label: 'Afspraak annuleren', path: change.cancelPath, secondary: true } : undefined,
        footnote: change.event === 'moved' ? 'De annuleringslink uit je oorspronkelijke bevestiging blijft geldig.' : undefined,
      }, change.event === 'new' ? 'booking/' + booking.id : undefined)
      : false
    const managers = settings?.[change.event] === true
      ? notifyManagers(booking.salon_id, {
        subject: `${label} · ${name}`, title: label, description: name,
        details: [['Klant', booking.customer_name], ...details],
        action: { label: 'Open agenda', path: '/admin/agenda' },
      }).catch(() => false)
      : true
    const [emailed, notified] = await Promise.all([customer, managers])
    if (!notified) console.warn('De salonmelding kon niet worden verzonden.')
    return emailed
  } catch {
    console.error('De afspraak is verwerkt maar de e-mail kon niet worden voorbereid.')
    return false
  }
}
