export const bookingService = {
  // Haal alleen de boekingen op van de specifieke salon via admin API (bypasst RLS)
  async getAllBookings(salonId: string) {
    try {
      const res = await fetch(`/api/bookings?salon_id=${encodeURIComponent(salonId)}`, {
        cache: 'no-store'
      })
      const data = await res.json()
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Fout bij ophalen boekingen')
      }
      return data.bookings || []
    } catch (error: any) {
      console.error("Error in getAllBookings:", error.message)
      throw error
    }
  },

  // Maak een boeking aan via admin API (bypasst RLS voor anonieme bezoekers)
  async createBooking(bookingData: any) {
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookingData)
      })
      const data = await res.json()
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Fout bij aanmaken boeking')
      }
      return data.booking
    } catch (error: any) {
      console.error("Error in createBooking:", error.message)
      throw error
    }
  }
}