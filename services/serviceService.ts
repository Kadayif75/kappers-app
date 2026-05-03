import { createClient } from '@/lib/supabase'
const supabase = createClient()

// Dit ID MOET exact matchen met de 'id' kolom in je 'salons' tabel
const MY_SALON_ID = 'b3a6270c-d8bd-4132-b428-9fa4b60b2e57'

export const serviceService = {
  async getAllServices() {
    const { data, error } = await supabase
      .from('services')
      .select('*')
      .order('name', { ascending: true })
    if (error) throw error
    return data || []
  },

  async updateService(id: string, updates: { name: string, price: number, duration: number }) {
    const { data, error } = await supabase
      .from('services')
      .update({
        name: updates.name,
        price: updates.price,
        duration: updates.duration,
        salon_id: MY_SALON_ID
      })
      .eq('id', id)
      .select()
    
    if (error) throw error
    return data ? data[0] : null
  },

  async createService(newService: { name: string, price: number, duration: number }) {
    const { data, error } = await supabase
      .from('services')
      .insert([
        { 
          name: newService.name,
          price: newService.price,
          duration: newService.duration,
          salon_id: MY_SALON_ID 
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