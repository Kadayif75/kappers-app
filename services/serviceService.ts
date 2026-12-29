import { apiFetch } from '@/services/http'
import type { Service, ServicePayload } from '@/lib/types'

export type Catalog = { services: Service[]; employees: { id: string; name: string }[] }

export const serviceService = {
  // 1. Haal alle diensten op, GEFILTERD op salon_id
  getAllServices: async (salonId: string): Promise<Catalog> => {
    const res = await apiFetch(`/api/services?salon_id=${encodeURIComponent(salonId)}`, {
      cache: 'no-store'
    })
    const data = await res.json()
    if (!res.ok || data.error) {
      throw new Error(data.error || 'Fout bij ophalen diensten')
    }
    return data
  },

  // 2. Maak een nieuwe dienst aan
  createService: async (salonId: string, payload: ServicePayload): Promise<Service> => {
    const res = await apiFetch('/api/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, salon_id: salonId })
    })
    const data = await res.json()
    if (!res.ok || data.error) {
      throw new Error(data.error || 'Fout bij aanmaken dienst')
    }
    return data.service
  },

  // 3. Update een bestaande dienst
  updateService: async (salonId: string, id: string, payload: ServicePayload): Promise<Service> => {
    const res = await apiFetch('/api/services', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, id, salon_id: salonId })
    })
    const data = await res.json()
    if (!res.ok || data.error) {
      throw new Error(data.error || 'Fout bij bijwerken dienst')
    }
    return data.service
  },

  // 4. Verwijder een dienst
  deleteService: async (salonId: string, id: string): Promise<void> => {
    const res = await apiFetch('/api/services', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, salon_id: salonId })
    })
    const data = await res.json()
    if (!res.ok || data.error) {
      throw new Error(data.error || 'Fout bij verwijderen dienst')
    }
  }
}
