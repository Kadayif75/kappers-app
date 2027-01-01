import 'server-only'
import { isEmail, mailConfig, sendMail, type Message } from '@/lib/mail'
import type { EmailPreference } from '@/lib/salonSettings'
import { createAdminClient } from '@/lib/supabase/admin'
import { appointmentMail } from '@/lib/appointmentMailCopy'
import { bookingCopy } from '@/lib/bookingCopy'
import { intlLocale, readLanguage, type Language } from '@/lib/language'

type Booking = {
  id: string | number
  salon_id: string
  customer_name: string
  customer_email: string | null
  customer_locale: string
  service_names: string | null
  booking_time: string
  employees: { name: string } | { name: string }[] | null
  notes: string | null
}

type Change = { event: 'new'; cancelPath: string; calendarPath?: string; includeNotes: boolean } | { event: 'cancel' } | { event: 'moved'; previous: string }

async function notifyManagers(salonId: string, message: Omit<Message, 'to'>) {
  const db = createAdminClient()
  const { data } = await db.rpc('barbr_salon_manager_emails', { p_salon: salonId })
  const recipients: { email: string }[] = Array.isArray(data) ? data : []
  const emails = recipients.map(row => row.email).filter(isEmail)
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
    function details(language: Language): [string, string][] {
      const copy = appointmentMail[language]
      const labels = bookingCopy[language]
      const date = new Intl.DateTimeFormat(intlLocale[language], {
        timeZone: 'Europe/Amsterdam', dateStyle: 'full', timeStyle: 'short',
      })
      const rows: [string, string][] = []
      if (change.event === 'moved') rows.push([copy.previous, date.format(new Date(change.previous))])
      rows.push([change.event === 'moved' ? copy.next : labels.dateTime, date.format(new Date(booking.booking_time))])
      if (booking.service_names) rows.push([labels.service, booking.service_names])
      if (employee?.name) rows.push([labels.employee, employee.name])
      if (preferences.data?.address) rows.push([copy.address, preferences.data.address])
      return rows
    }

    const language = readLanguage(booking.customer_locale) ?? 'nl'
    const copy = appointmentMail[language]
    const label = { new: 'Nieuwe afspraak', cancel: 'Afspraak geannuleerd', moved: 'Afspraak verzet' }[change.event]
    const customerTitle = { new: copy.newTitle, cancel: copy.cancelTitle, moved: copy.movedTitle }[change.event]
    const customerDetails = details(language)
    if (change.event === 'new' && change.includeNotes && booking.notes) customerDetails.push([copy.notes, booking.notes])
    const customer = booking.customer_email && isEmail(booking.customer_email)
      ? sendMail({
        to: booking.customer_email, language, subject: copy[change.event](name),
        title: customerTitle, greeting: copy.hello(booking.customer_name), description: copy[change.event](name),
        details: customerDetails,
        action: change.event === 'new' ? { label: copy.cancelAction, path: change.cancelPath, secondary: true } : undefined,
        extraLink: change.event === 'new' && change.calendarPath ? {
          label: { nl: 'Zet in je agenda', en: 'Add to your calendar', fr: 'Ajouter à votre agenda', de: 'Zum Kalender hinzufügen' }[language],
          path: change.calendarPath,
        } : undefined,
        footnote: change.event === 'moved' ? copy.movedNote : undefined,
      }, change.event === 'new' ? 'booking/' + booking.id : undefined)
      : false
    const managers = settings?.[change.event] === true
      ? notifyManagers(booking.salon_id, {
        subject: `${label} · ${name}`, title: label, description: name,
        details: [['Klant', booking.customer_name], ...details('nl')],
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
