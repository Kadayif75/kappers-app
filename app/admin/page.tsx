import { createClient } from '@/lib/supabase' // Check of dit pad klopt!
import { redirect } from 'next/navigation'

export default async function AdminDashboard() {
  const supabase = createClient()
  
  // Extra check: Ben je wel echt ingelogd?
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  // Haal profiel info op (zoals de naam van de salon)
  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role, salons(name)')
    .eq('id', user.id)
    .single()

  return (
    <main className="min-h-screen bg-[#F8FAFC] p-8 text-black">
      {/* Header */}
      <div className="max-w-7xl mx-auto mb-12 flex justify-between items-end">
        <div>
          <p className="text-[10px] font-black text-emerald-500 uppercase tracking-[0.3em] mb-2 italic">
            SaaS Portal — {(profile?.salons as any)?.name || 'Musti Legend'}
          </p>
          <h1 className="text-6xl font-black italic uppercase tracking-tighter">
            Dashboard
          </h1>
        </div>
        <div className="text-right border-l-2 border-black pl-6">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400 text-black">Ingelogd als</p>
          <p className="font-black italic uppercase">{profile?.full_name}</p>
          <p className="text-[10px] bg-black text-white px-2 py-1 mt-1 inline-block font-bold uppercase">{profile?.role}</p>
        </div>
      </div>

      {/* Grid met opties */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        
        {/* Kaart 1: Medewerkers */}
        <div className="group bg-white border-4 border-black p-8 shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-2 hover:translate-y-2 transition-all">
          <h2 className="text-3xl font-black italic uppercase mb-2">Team</h2>
          <p className="text-slate-500 font-medium mb-8">Nodig kappers uit en beheer hun werkroosters.</p>
          <button className="w-full bg-black text-white p-4 font-black uppercase tracking-widest text-xs hover:bg-emerald-500 transition-colors">
            Beheer Medewerkers
          </button>
        </div>

        {/* Kaart 2: Diensten */}
        <div className="group bg-white border-4 border-black p-8 shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-2 hover:translate-y-2 transition-all">
          <h2 className="text-3xl font-black italic uppercase mb-2">Services</h2>
          <p className="text-slate-500 font-medium mb-8">Pas je knipbeurten, prijzen en tijdsduur aan.</p>
          <button className="w-full bg-black text-white p-4 font-black uppercase tracking-widest text-xs hover:bg-emerald-500 transition-colors">
            Beheer Diensten
          </button>
        </div>

        {/* Kaart 3: Instellingen */}
        <div className="group bg-white border-4 border-black p-8 shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-2 hover:translate-y-2 transition-all opacity-50">
          <h2 className="text-3xl font-black italic uppercase mb-2">Instellingen</h2>
          <p className="text-slate-500 font-medium mb-8">Pas je salon-gegevens en openingstijden aan.</p>
          <span className="block text-center font-black uppercase text-[10px] tracking-[0.2em]">Coming Soon</span>
        </div>

      </div>
    </main>
  )
}