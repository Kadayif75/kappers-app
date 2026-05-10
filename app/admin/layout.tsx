import Link from 'next/link'
import LogoutButton from './LogoutButton' // Importeer je nieuwe knop

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <nav className="flex justify-between items-center px-12 py-6 border-b border-slate-100 bg-white shadow-sm sticky top-0 z-50">
        
        {/* Links: Logo */}
        <div className="w-24">
          <span className="text-[10px] font-black italic">MUSTI.</span>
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
          <LogoutButton /> {/* Hier staat nu de verbeterde knop */}
        </div>
      </nav>

      {/* Main Content */}
      <div className="animate-in fade-in duration-500">
        {children}
      </div>
    </div>
  )
}