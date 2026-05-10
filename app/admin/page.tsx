import { createClient } from '@/lib/supabase/client'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function AdminDashboard() {
  const supabase = createClient()
  
  // 1. Harde sessie check
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  // 2. Haal profiel info op met join naar salons
  const { data: profile } = await supabase
    .from('profiles')
    .select(`
      full_name, 
      role, 
      salons (
        name
      )
    `)
    .eq('id', user.id)
    .single()

  /** * TYPE FIX: Omdat Supabase soms een array teruggeeft bij joins, 
   * dwingen we hier een veilige string-check af voor de salon-naam.
   * Dit lost de fout op image_dfaa7c.png op.
   */
  const salonData = profile?.salons as any
  const salonName = Array.isArray(salonData) 
    ? salonData[0]?.name 
    : salonData?.name

  return (
    <main className="min-h-screen bg-[#F8FAFC] p-8 text-black">
      {/* Header sectie */}
      <div className="max-w-7xl mx-auto mb-12 flex justify-between items-end">
        <div>
          <p className="text-[10px] font-black text-emerald-500 uppercase tracking-[0.3em] mb-2 italic">
            SaaS Portal — {salonName || 'Musti Legend'}
          </p>
          <h1 className="text-6xl font-black italic uppercase tracking-tighter">
            Dashboard
          </h1>
        </div>
        
        <div className="text-right border-l-2 border-black pl-6">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Ingelogd als</p>
          <p className="font-black italic uppercase text-xl">{profile?.full_name || 'Gebruiker'}</p>
          <p className="text-[10px] bg-black text-white px-2 py-1 mt-1 inline-block font-bold uppercase tracking-tighter">
            {profile?.role || 'Beheerder'}
          </p>
        </div>
      </div>

      {/* Navigatie Grid */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        
        {/* Kaart 1: Agenda (De belangrijkste voor een kapper) */}
        <Link href="/admin/agenda" className="group">
          <div className="bg-white border-4 border-black p-8 shadow-[12_12px_0px_0px_rgba(0,0,0,1)] group-hover:shadow-none group-hover:translate-x-2 group-hover:translate-y-2 transition-all h-full">
            <h2 className="text-3xl font-black italic uppercase mb-2">Agenda</h2>
            <p className="text-slate-500 font-medium mb-8">Bekijk de dagplanning en nieuwe boekingen.</p>
            <div className="w-full bg-black text-white p-4 text-center font-black uppercase tracking-widest text-xs group-hover:bg-emerald-500 transition-colors">
              Open Agenda
            </div>
          </div>
        </Link>

        {/* Kaart 2: Team / Medewerkers */}
        <Link href="/admin/medewerkers" className="group">
          <div className="bg-white border-4 border-black p-8 shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] group-hover:shadow-none group-hover:translate-x-2 group-hover:translate-y-2 transition-all h-full">
            <h2 className="text-3xl font-black italic uppercase mb-2">Team</h2>
            <p className="text-slate-500 font-medium mb-8">Nodig kappers uit en beheer hun werkroosters.</p>
            <div className="w-full bg-black text-white p-4 text-center font-black uppercase tracking-widest text-xs group-hover:bg-emerald-500 transition-colors">
              Beheer Medewerkers
            </div>
          </div>
        </Link>

        {/* Kaart 3: Diensten */}
        <Link href="/admin/diensten" className="group">
          <div className="bg-white border-4 border-black p-8 shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] group-hover:shadow-none group-hover:translate-x-2 group-hover:translate-y-2 transition-all h-full">
            <h2 className="text-3xl font-black italic uppercase mb-2">Services</h2>
            <p className="text-slate-500 font-medium mb-8">Pas je knipbeurten, prijzen en tijdsduur aan.</p>
            <div className="w-full bg-black text-white p-4 text-center font-black uppercase tracking-widest text-xs group-hover:bg-emerald-500 transition-colors">
              Beheer Diensten
            </div>
          </div>
        </Link>

      </div>
    </main>
  )
}