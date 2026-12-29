'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { SWRConfig, type Cache } from 'swr'
import { watchAccount } from '@/services/accountAuth'
import type { Salon } from '@/services/contracts'

const AdminSalonContext = createContext<Salon | null>(null)

export function AdminSalonProvider({ salon, userId, children }: {
  salon: Salon; userId: string; children: ReactNode
}) {
  // The account and salon key in AdminLayout creates a new store on every switch.
  const [cache] = useState<Cache>(() => new Map())
  const [signedOut, setSignedOut] = useState(false)

  useEffect(() => {
    return watchAccount((event, activeUserId) => {
      if (event === 'ended' || (activeUserId && activeUserId !== userId)) {
        for (const key of cache.keys()) cache.delete(key)
        setSignedOut(true)
        window.location.replace('/login')
      }
    })
  }, [cache, userId])

  if (signedOut) return null
  return (
    <SWRConfig value={{ provider: () => cache, dedupingInterval: 3000 }}>
      <AdminSalonContext.Provider value={salon}>{children}</AdminSalonContext.Provider>
    </SWRConfig>
  )
}

export function useAdminSalon() {
  const salon = useContext(AdminSalonContext)
  if (!salon) throw new Error('Geen actieve salon.')
  return { salon, salonId: salon.id }
}
