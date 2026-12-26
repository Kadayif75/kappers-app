import type { OpeningDay } from '@/lib/salonSettings'
import { offsetDays, salonDay, salonMinute } from '../agenda/agendaDate'

export const demoEmployees = [
  { id: 'noor', name: 'Noor Demo', specialty: 'Knippen en styling' },
  { id: 'sam', name: 'Sam Demo', specialty: 'Baard en klassieke coupe' },
  { id: 'riley', name: 'Riley Demo', specialty: 'Fades en styling' },
]

export const demoServices = [
  { name: 'Knippen', price: 28, duration: 30, description: 'Knippen, stylen en advies.' },
  { name: 'Baard trimmen', price: 18, duration: 20, description: 'Trimmen en scherpe contouren.' },
  { name: 'Knippen en baard', price: 42, duration: 50, description: 'Een volledige behandeling in één afspraak.' },
  { name: 'Skin fade', price: 33, duration: 40, description: 'Een korte coupe met een geleidelijke overgang.' },
]

const demoCustomers = ['Robin Demo', 'Alex Demo', 'Jamie Demo', 'Sacha Demo', 'Charlie Demo', 'Jules Demo', 'Bo Demo', 'Mika Demo']
const times = ['09:30', '10:15', '11:45', '13:00', '14:15', '15:30', '16:15', '17:00']

export const demoOpeningHours: OpeningDay[] = Array.from({ length: 7 }, () => ({ open: true, slots: [{ start: '09:00', end: '18:00' }] }))

export const demoReviews = [
  { name: 'Robin Demo', barber: 'Noor Demo', rating: 5, text: 'Precies het kapsel dat ik in gedachten had.' },
  { name: 'Jamie Demo', barber: 'Sam Demo', rating: 5, text: 'Online boeken ging snel en ik was meteen aan de beurt.' },
  { name: 'Sacha Demo', barber: 'Riley Demo', rating: 4, text: 'Fijne salon en goed advies over styling.' },
]

export function demoBookings(now: Date) {
  const today = salonDay(now)
  return Array.from({ length: 21 }, (_, index) => {
    const date = offsetDays(today, index - 14)
    return times.slice(0, 5 + index % 4).map((time, slot) => {
      const employee = demoEmployees[(slot + index) % demoEmployees.length]
      const service = demoServices[(slot + index) % demoServices.length]
      const customer = demoCustomers[(slot + index * 3) % demoCustomers.length]
      const [hour, minute] = time.split(':').map(Number)
      const winter = new Date(`${date}T${time}:00+01:00`)
      const instant = salonMinute(winter) === hour * 60 + minute ? winter : new Date(`${date}T${time}:00+02:00`)
      const elapsed = instant < now
      return {
        id: `demo-${date}-${slot}`,
        employee_id: employee.id,
        employees: { name: employee.name },
        booking_time: instant.toISOString(),
        customer_name: customer,
        customer_email: `${customer.split(' ')[0].toLowerCase()}@voorbeeld.invalid`,
        service_names: service.name,
        total_duration: service.duration,
        total_price: service.price,
        status: elapsed ? (slot === 2 && index % 5 === 0 ? 'no_show' : 'completed') : 'confirmed',
        tip: elapsed && slot % 3 === 0 ? 3 : 0,
      }
    })
  }).flat()
}

export type DemoBooking = ReturnType<typeof demoBookings>[number]
