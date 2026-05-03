import Link from 'next/link'

// Gebruik 'export default' zodat Next.js weet dat dit de component is
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <nav className="flex justify-center gap-8 py-6 border-b border-slate-100 bg-white shadow-sm sticky top-0 z-50">
        <Link href="/admin/agenda" className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-black transition-all">
          📅 Agenda
        </Link>
        <Link href="/admin/diensten" className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-black transition-all">
          ✂️ Diensten Beheer
        </Link>
      </nav>
      <div className="animate-in fade-in duration-500">
        {children}
      </div>
    </div>
  )
}