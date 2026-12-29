import { useEffect } from 'react'
import useSWR from 'swr'
import { serviceService, type Catalog } from '@/services/serviceService'
import type { ServicePayload } from '@/lib/types'
import { subscribeToWorkspace } from '@/services/realtime'
import { showLiveToast } from '@/components/LiveToast'

export function useServices(salonId: string, initialCatalog: Catalog | null) {
  const { data: catalog, error, mutate } = useSWR(
    ['services', salonId], () => serviceService.getAllServices(salonId),
    { fallbackData: initialCatalog ?? undefined },
  )

  useEffect(() => {
    const scope = { salonId }
    return subscribeToWorkspace('services-changes-' + salonId, [
      { collection: 'staff', scope, onChange: () => { void mutate() } },
      { collection: 'treatments', scope, onChange: change => {
        if (change.kind === 'created') showLiveToast('Nieuwe dienst', 'Een behandeling is toegevoegd', '✂️')
        if (change.kind === 'updated') showLiveToast('Dienst bijgewerkt', 'Het behandelaanbod is gewijzigd', '✏️')
        void mutate()
      } },
    ], () => { void mutate() })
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
