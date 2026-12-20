'use client'

import type { Catalog } from '@/services/serviceService'
import TreatmentWorkspace from './TreatmentWorkspace'
import { useServices } from './_hooks/useServices'

export function DienstenView({ salonId, initialCatalog }: { salonId: string; initialCatalog: Catalog | null }) {
  const { services, employees, isLoading, loadError, refresh, saveService, removeService } = useServices(salonId, initialCatalog)
  return (
    <TreatmentWorkspace
      services={services}
      employees={employees}
      loading={isLoading}
      loadError={loadError}
      onRetry={() => { void refresh() }}
      onSave={saveService}
      onDelete={removeService}
    />
  )
}
