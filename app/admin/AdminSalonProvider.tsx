'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { SWRConfig, type Cache } from 'swr'
import { createClient } from '@/lib/supabase/client'
import type { Salon } from '@/lib/supabase/management'

const AdminSalonContext = createContext<Salon | null>(null)

export function AdminSalonProvider({ salon, userId, children }: {
  salon: Salon; userId: string; children: ReactNode
}) {
  // The account and salon key in AdminLayout creates a new store on every switch.
  const [cache] = useState<Cache>(() => new Map())
  const [signedOut, setSignedOut] = useState(false)

  useEffect(() => {
    const { data: { subscription } } = createClient().auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (session && session.user.id !== userId)) {
        for (const key of cache.keys()) cache.delete(key)
        setSignedOut(true)
        window.location.replace('/login')
      }
    })
    return () => subscription.unsubscribe()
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
