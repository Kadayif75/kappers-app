import { createClient } from '@/lib/supabase/client'

const supabase = createClient()

export const bookingService = {
  // Haal alle boekingen op zonder de 'services' relatie
  async getAllBookings() {
    try {
      const { data, error } = await supabase
        .from('bookings')
        .select(`
          *,
          employees ( name )
        `)
        .order('booking_time', { ascending: true })

      if (error) throw error
      return data || []
    } catch (error: any) {
      console.error("Error in getAllBookings:", error.message)
      throw error
    }
  },

  // Maak een boeking aan met de juiste kolomnamen uit jouw tabel
  async createBooking(bookingData: any) {
    try {
      const { data, error } = await supabase
        .from('bookings')
        .insert([{
          customer_name: bookingData.customer_name,
          customer_email: bookingData.customer_email,
          booking_time: bookingData.booking_time,
          salon_id: bookingData.salon_id,
          employee_id: bookingData.employee_id,
          status: 'confirmed',
          service_names: bookingData.service_names, 
          total_price: bookingData.total_price,
          total_duration: bookingData.total_duration,
          notes: bookingData.notes // <-- HIER TOEGEVOEGD: Schrijft de opmerking nu wél naar de database
        }])
        .select()
        .single()

      if (error) throw error
      return data
    } catch (error: any) {
      console.error("Error in createBooking:", error.message)
      throw error
    }
  }
}