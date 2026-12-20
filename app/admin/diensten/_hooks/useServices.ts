import { useEffect } from 'react'
import useSWR from 'swr'
import { serviceService, type Catalog } from '@/services/serviceService'
import type { ServicePayload } from '@/lib/types'
import { createClient } from '@/lib/supabase/client'
import { showLiveToast } from '@/components/LiveToast'

export function useServices(salonId: string, initialCatalog: Catalog | null) {
  const { data: catalog, error, mutate } = useSWR(
    ['services', salonId], () => serviceService.getAllServices(salonId),
    { fallbackData: initialCatalog ?? undefined },
  )

  useEffect(() => {
    const supabase = createClient()
    let connected = false
    const channel = supabase
      .channel(`services-changes-${salonId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'employees' }, payload => {
        if (payload.eventType === 'DELETE' || payload.new.salon_id === salonId) void mutate()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, payload => {
        if (payload.eventType !== 'DELETE' && payload.new.salon_id !== salonId) return
        if (payload.eventType === 'INSERT') showLiveToast('Nieuwe dienst', 'Een behandeling is toegevoegd', '✂️')
        if (payload.eventType === 'UPDATE') showLiveToast('Dienst bijgewerkt', 'Het behandelaanbod is gewijzigd', '✏️')
        void mutate()
      })
      .subscribe(state => {
        if (state !== 'SUBSCRIBED') return
        if (connected) void mutate()
        connected = true
      })
    return () => { void supabase.removeChannel(channel) }
  }, [salonId, mutate])

  function updateCatalog(update: (value: Catalog) => Catalog) {
    return mutate(current => update(current ?? catalog ?? { services: [], employees: [] }), { revalidate: false })
  }

  async function saveService(id: string | null, payload: ServicePayload) {
    const saved = id
      ? await serviceService.updateService(salonId, id, payload)
      : await serviceService.createService(salonId, payload)
    await updateCatalog(current => ({
      ...current,
      services: [...current.services.filter(service => service.id !== saved.id), saved],
    }))
    return saved
  }

  async function removeService(id: string) {
    await serviceService.deleteService(salonId, id)
    await updateCatalog(current => ({ ...current, services: current.services.filter(service => service.id !== id) }))
  }

  return {
    services: catalog?.services ?? [],
    employees: catalog?.employees ?? [],
    isLoading: !catalog && !error,
    loadError: Boolean(error),
    refresh: mutate,
    saveService,
    removeService,
  }
}
