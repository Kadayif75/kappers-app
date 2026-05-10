import { createClient } from '@/lib/supabase/client'
const supabase = createClient()

export const serviceService = {
  // 1. Voeg salonId toe aan de getAllServices functie
  async getAllServices(salonId: string) {
    const { data, error } = await supabase
      .from('services')
      .select('*')
      .eq('salon_id', salonId) // Filter nu specifiek op deze salon
      .order('name', { ascending: true })
    
    if (error) throw error
    return data || []
  },

  // 2. Salon_id is hier niet nodig voor een update (id is uniek), maar mag blijven
  async updateService(id: string, updates: { name: string, price: number, duration: number }) {
    const { data, error } = await supabase
      .from('services')
      .update({
        name: updates.name,
        price: updates.price,
        duration: updates.duration
      })
      .eq('id', id)
      .select()
    
    if (error) throw error
    return data ? data[0] : null
  },

  // 3. Zorg dat createService het salonId uit de payload pakt
  async createService(newService: { name: string, price: number, duration: number, salon_id: string }) {
    const { data, error } = await supabase
      .from('services')
      .insert([
        { 
          name: newService.name,
          price: newService.price,
          duration: newService.duration,
          salon_id: newService.salon_id // Pak het ID uit de payload
        }
      ])
      .select()

    if (error) throw error
    return data ? data[0] : null
  },

  async deleteService(id: string) {
    const { error } = await supabase
      .from('services')
      .delete()
      .eq('id', id)
    if (error) throw error
  }
}