import type { AgendaBooking } from '../agenda/AgendaBoard'

export type Employee = {
  id: string
  name: string
  is_active?: boolean
  created_at?: string
  email?: string
  phone?: string
  specialty?: string
  experience?: number
  shown_on_page?: boolean
  photo?: string
  start_time?: string
  end_time?: string
  slot_duration?: number
  working_days?: number[]
}

export type Invitation = { id: string; name: string; email: string }
export type TeamBooking = Pick<AgendaBooking, 'id' | 'employee_id' | 'booking_time' | 'customer_name' | 'service_names' | 'status' | 'total_price'>
