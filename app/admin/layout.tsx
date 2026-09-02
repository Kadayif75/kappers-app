'use client'
import { createContext, useContext, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import LogoutButton from './LogoutButton'
import LiveToast from '@/components/LiveToast'

// Context aanmaken om salonId en salonData te delen met sub-pagina's
const AdminSalonContext = createContext<{ salonId: string; salon: any } | null>(null)

export const useAdminSalon = () => {
  const context = useContext(AdminSalonContext)
  if (!context) throw new Error('useAdminSalon moet binnen AdminSalonProvider gebruikt worden')
  return context
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient()
  const router = useRouter()
  
  const [salonData, setSalonData] = useState<{ salonId: string; salon: any } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const checkUserAndSalon = async () => {
      setLoading(true)

      // 1. Wie is er momenteel ingelogd?
      const { data: { user } } = await supabase.auth.getUser()
      
      if (!user) {
        router.push('/login')
        return
      }

      // 2. Welke salon hoort bij deze ingelogde manager?
      const { data: managerLink, error } = await supabase
        .from('salon_managers')
        .select('salon_id, salons(*)')
        .eq('user_id', user.id)
        .single()

      if (error || !managerLink) {
        console.error('Geen salon gekoppeld aan deze gebruiker:', error)
        setLoading(false)
        return
      }

      // 3. Opslaan in state
      setSalonData({
        salonId: managerLink.salon_id,
        salon: managerLink.salons
      })
      setLoading(false)
    }

    checkUserAndSalon()
  }, [])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center font-black uppercase text-xs tracking-widest bg-white text-slate-900">
        Admin laden...
      </div>
    )
  }

  if (!salonData) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center bg-white text-slate-900">
        <div>
          <h1 className="text-4xl font-black uppercase italic tracking-tighter mb-2">Geen toegang</h1>
          <p className="text-slate-400 font-bold text-[10px] uppercase tracking-widest">Er is geen salon aan jouw account gekoppeld.</p>
        </div>
      </div>
    )
  }

  return (
    <AdminSalonContext.Provider value={salonData}>
      <div className="min-h-screen bg-[#F8FAFC] font-sans text-slate-900">
        {/* Jouw originele navigatiebalk, nu dynamisch gevuld */}
        <nav className="flex justify-between items-center px-12 py-6 border-b border-slate-100 bg-white shadow-sm sticky top-0 z-50">
          
          {/* Links: Dynamisch Logo (Naam van de ingelogde salon) */}
          <div className="min-w-24">
            <span className="text-[10px] font-black italic uppercase tracking-wider">
              {salonData.salon.name}.
            </span>
          </div>

          {/* Midden: Navigatie */}
          <div className="flex gap-8">
            <Link href="/admin/agenda" className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-black transition-all">
              📅 Agenda
            </Link>
            <Link href="/admin/diensten" className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-black transition-all">
              ✂️ Diensten
            </Link>
            <Link href="/admin/medewerkers" className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-black transition-all">
              👥 Team
            </Link>
          </div>

          {/* Rechts: Logout Knop */}
          <div className="w-24 flex justify-end">
            <LogoutButton />
          </div>
        </nav>

        {/* Main Content */}
        <div className="animate-in fade-in duration-500">
          {children}
        </div>
        <LiveToast />
      </div>
    </AdminSalonContext.Provider>
  )
}