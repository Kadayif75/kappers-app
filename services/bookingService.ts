import type { BookingChoice } from '@/lib/bookingSchedule'
import { bookingCopy } from '@/lib/bookingCopy'
import { languageHeader, type Language } from '@/lib/language'

export type BookingReceipt = { id: string; cancelPath: string; emailed: boolean }

type BookingRequest = BookingChoice & {
  customer_name: string
  customer_email: string
  booking_time: string
  notes: string
  otpCode: string
}

export const bookingService = {
  async getAllBookings(salonId: string, week?: string) {
    const query = new URLSearchParams({ salon_id: salonId })
    if (week) query.set('week', week)
    const response = await fetch(`/api/bookings?${query}`, { cache: 'no-store' })
    const data = await response.json()
    if (!response.ok || !data.success) throw new Error(data.error || 'Boekingen konden niet worden geladen.')
    return data.bookings
  },

  async createBooking(bookingData: BookingRequest, language: Language = 'nl'): Promise<BookingReceipt> {
    const response = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [languageHeader]: language },
      body: JSON.stringify(bookingData),
    })
    const data = await response.json()
    if (!response.ok || !data.booking) {
      const copy = bookingCopy[language]
      throw new Error(response.status === 429 ? copy.rateLimited : data.error || copy.bookingError)
    }
    return data.booking
  },
}
