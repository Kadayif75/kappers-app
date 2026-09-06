import { Service, ServicePayload } from '@/lib/types'

export const serviceService = {
  // 1. Haal alle diensten op, GEFILTERD op salon_id
  getAllServices: async (salonId: string): Promise<Service[]> => {
    const res = await fetch(`/api/services?salon_id=${encodeURIComponent(salonId)}`, {
      cache: 'no-store'
    })
    const data = await res.json()
    if (!res.ok || data.error) {
      throw new Error(data.error || 'Fout bij ophalen diensten')
    }
    return data.services || []
  },

  // 2. Maak een nieuwe dienst aan
  createService: async (payload: ServicePayload): Promise<Service> => {
    const res = await fetch('/api/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const data = await res.json()
    if (!res.ok || data.error) {
      throw new Error(data.error || 'Fout bij aanmaken dienst')
    }
    return data.service
  },

  // 3. Update een bestaande dienst
  updateService: async (id: string, payload: Partial<ServicePayload>): Promise<Service> => {
    const res = await fetch('/api/services', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...payload })
    })
    const data = await res.json()
    if (!res.ok || data.error) {
      throw new Error(data.error || 'Fout bij bijwerken dienst')
    }
    return data.service
  },

  // 4. Verwijder een dienst
  deleteService: async (id: string): Promise<void> => {
    const res = await fetch('/api/services', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    })
    const data = await res.json()
    if (!res.ok || data.error) {
      throw new Error(data.error || 'Fout bij verwijderen dienst')
    }
  }
}