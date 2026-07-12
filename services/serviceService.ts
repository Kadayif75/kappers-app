import { createClient } from '@/lib/supabase/client'
import { Service, ServicePayload } from '@/lib/types'

const supabase = createClient()

export const serviceService = {
  // 1. Haal alle diensten op, GEFILTERD op salon_id
  getAllServices: async (salonId: string): Promise<Service[]> => {
    const { data, error } = await supabase
      .from('services')
      .select('*')
      .eq('salon_id', salonId) // Zorgt ervoor dat salons elkaars diensten niet zien
      .order('created_at', { ascending: true })

    if (error) throw error
    return data || []
  },

  // 2. Maak een nieuwe dienst aan (salon_id zit al in de payload vanuit de hook)
  createService: async (payload: ServicePayload): Promise<Service> => {
    const { data, error } = await supabase
      .from('services')
      .insert([payload])
      .select()
      .single()

    if (error) throw error
    return data
  },

  // 3. Update een bestaande dienst
  updateService: async (id: string, payload: Partial<ServicePayload>): Promise<Service> => {
    const { data, error } = await supabase
      .from('services')
      .update(payload)
      .eq('id', id)
      .select()
      .single()

    if (error) throw error
    return data
  },

  // 4. Verwijder een dienst
  deleteService: async (id: string): Promise<void> => {
    const { error } = await supabase
      .from('services')
      .delete()
      .eq('id', id)

    if (error) throw error
  }
}