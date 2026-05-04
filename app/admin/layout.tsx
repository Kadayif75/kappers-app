import Link from 'next/link'
import { signOut } from '@/app/(auth)/actions'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <nav className="flex justify-between items-center px-12 py-6 border-b border-slate-100 bg-white shadow-sm sticky top-0 z-50">
        
        {/* Links: Logo */}
        <div className="w-24">
          <span className="text-[10px] font-black italic">MUSTI.</span>
        </div>

        {/* Midden: Navigatie (stijl van je eerste code) */}
        <div className="flex gap-8">
          <Link 
            href="/admin/agenda" 
            className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-black transition-all"
          >
            📅 Agenda
          </Link>
          <Link 
            href="/admin/diensten" 
            className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-black transition-all"
          >
            ✂️ Diensten Beheer
          </Link>
          <Link 
            href="/admin/medewerkers" 
            className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-black transition-all"
          >
            👥 Team
          </Link>
        </div>

        {/* Rechts: Logout */}
        <div className="w-24 flex justify-end">
          <form action={signOut}>
            <button 
              type="submit"
              className="group flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-red-500 transition-all"
            >
              <span>Logout</span>
              <svg 
                xmlns="http://www.w3.org/2000/svg" 
                fill="none" 
                viewBox="0 0 24 24" 
                strokeWidth={2.5} 
                stroke="currentColor" 
                className="w-4 h-4 group-hover:translate-x-1 transition-transform"
              >
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" 
                />
              </svg>
            </button>
          </form>
        </div>
      </nav>

      {/* Animatie van je eerste layout */}
      <div className="animate-in fade-in duration-500">
        {children}
      </div>
    </div>
  )
}