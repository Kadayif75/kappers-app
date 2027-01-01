import { apiJson, jsonBody, type ApiFailure } from './http'
import type { BookingChoice, BookingSummary } from './contracts'
import { bookingCopy } from '@/lib/bookingCopy'
import { languageHeader, type Language } from '@/lib/language'

export type BookingReceipt = {
  id: string
  cancelPath: string
  calendarPath?: string
  calendarTiming?: { start: string; end: string }
  emailed: boolean
}

type BookingRequest = BookingChoice & {
  customer_name: string
  customer_email: string
  booking_time: string
  notes: string
}

export const bookingService = {
  async getAllBookings(salonId: string, week?: string): Promise<BookingSummary[]> {
    const query = new URLSearchParams({ salon_id: salonId })
    if (week) query.set('week', week)
    const { ok, data } = await apiJson<ApiFailure & { success?: boolean; bookings?: BookingSummary[] }>(`/api/bookings?${query}`, { cache: 'no-store' })
    if (!ok || !data.success || !data.bookings) throw new Error(data.error || 'Boekingen konden niet worden geladen.')
    return data.bookings
  },

  async createBooking(bookingData: BookingRequest, language: Language = 'nl'): Promise<BookingReceipt> {
    const body = jsonBody(bookingData)
    const { ok, status, data } = await apiJson<ApiFailure & { booking?: BookingReceipt }>('/api/bookings', {
      ...body, method: 'POST', headers: { ...body.headers, [languageHeader]: language },
    })
    if (!ok || !data.booking) {
      const copy = bookingCopy[language]
      throw new Error(status === 429 ? copy.rateLimited : data.error || copy.bookingError)
    }
    return data.booking
  },
}
