// services/bookingService.ts
import { createClient } from '@/lib/supabase/client'

const supabase = createClient()

export const bookingService = {
  /**
   * Haalt alle boekingen op uit de database.
   * Inclusief de naam van de kapper (via de employees relatie).
   */
  async getAllBookings() {
    try {
      const { data, error } = await supabase
        .from('bookings')
        .select(`
          *,
          employees (
            name
          )
        `)
        .order('booking_time', { ascending: true })

      if (error) throw error
      return data || []
    } catch (error: any) {
      console.error("Error in bookingService.getAllBookings:", error.message)
      throw error
    }
  },

  /**
   * Verwijdert een specifieke boeking op basis van het ID.
   */
  async deleteBooking(id: string) {
    try {
      const { error } = await supabase
        .from('bookings')
        .delete()
        .eq('id', id)

      if (error) throw error
      return true
    } catch (error: any) {
      console.error("Error in bookingService.deleteBooking:", error.message)
      throw error
    }
  },

  /**
   * (Optioneel) Haal een enkele boeking op
   */
  async getBookingById(id: string) {
    try {
      const { data, error } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', id)
        .single()

      if (error) throw error
      return data
    } catch (error: any) {
      console.error("Error in bookingService.getBookingById:", error.message)
      throw error
    }
  }
}