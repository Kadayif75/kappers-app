// services/bookingService.ts
import { createClient } from '@/lib/supabase/client'

const supabase = createClient()

export const bookingService = {
  /**
   * NIEUW: Maakt een nieuwe boeking aan in de database.
   */
  async createBooking(bookingData: {
    customer_name: string;
    customer_email: string;
    service_id: string;
    employee_id: string;
    booking_time: string;
    salon_id: string;
  }) {
    try {
      const { data, error } = await supabase
        .from('bookings')
        .insert([bookingData])
        .select()
        .single()

      if (error) throw error
      return data
    } catch (error: any) {
      console.error("Error in bookingService.createBooking:", error.message)
      throw error
    }
  },

  /**
   * NIEUW: Haalt alle beschikbare diensten op voor het keuze-menu.
   */
  async getServices() {
    const { data, error } = await supabase.from('services').select('*')
    if (error) throw error
    return data
  },

  /**
   * NIEUW: Haalt alle medewerkers op voor het keuze-menu.
   */
  async getEmployees() {
    const { data, error } = await supabase.from('employees').select('*')
    if (error) throw error
    return data
  },

  /**
   * Haalt alle boekingen op (voor de admin agenda).
   */
  async getAllBookings() {
    try {
      const { data, error } = await supabase
        .from('bookings')
        .select(`
          *,
          employees ( name ),
          services ( name )
        `)
        .order('booking_time', { ascending: true })

      if (error) throw error
      return data || []
    } catch (error: any) {
      console.error("Error in bookingService.getAllBookings:", error.message)
      throw error
    }
  },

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
  }
}