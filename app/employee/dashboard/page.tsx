import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import Link from 'next/link'
import CalendarView from './CalendarView'
import LiveToast from '@/components/LiveToast'

interface BookingRow {
  id: number
  booking_time: string
  customer_name: string | null
  notes: string | null
  service_names: string | null
  total_price: number | null
  total_duration: number | null
}

const BESCHIKBARE_DAGEN = [
  { id: 1, label: 'Ma' },
  { id: 2, label: 'Di' },
  { id: 3, label: 'Wo' },
  { id: 4, label: 'Do' },
  { id: 5, label: 'Vr' },
  { id: 6, label: 'Za' },
  { id: 0, label: 'Zo' },
]

export default async function EmployeeDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const supabase = await createClient()
  const { tab } = await searchParams
  const activeTab = tab || 'agenda'

  // 1. Controleer of de gebruiker is ingelogd
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    redirect('/login')
  }

  // 2. Haal de medewerkergegevens op (inclusief working_days)
  const { data: empData, error: empError } = await supabase
    .from('employees')
    .select('id, name, start_time, end_time, working_days')
    .eq('user_id', user.id)
    .single()

  if (empError || !empData) {
    return (
      <div className="p-8 text-center font-black italic uppercase text-red-500">
        Geen medewerkersprofiel gevonden.
      </div>
    )
  }

  // Zorg dat de huidige werkdagen veilig als array van nummers worden uitgelezen
  const huidigeWerkdagen: number[] = Array.isArray(empData.working_days)
    ? empData.working_days.map(Number)
    : []

  // 3. Haal de boekingen op
  const { data: aptData, error: aptError } = await supabase
    .from('bookings')
    .select('id, booking_time, customer_name, notes, service_names, total_price, total_duration')
    .eq('employee_id', empData.id)

  if (aptError) {
    console.error('Fout bij ophalen boekingen:', aptError.message)
  }

  // 4. Transformeer de boekingen naar FullCalendar formaat
  const formattedEvents = ((aptData as BookingRow[]) || []).map((apt) => {
    const startDate = new Date(apt.booking_time)
    const durationMinutes = apt.total_duration || 50
    const endDate = new Date(startDate.getTime() + durationMinutes * 60 * 1000)

    const displayTitle = apt.service_names 
      ? `${apt.customer_name || 'Afspraak'} (${apt.service_names})` 
      : (apt.customer_name || 'Afspraak')

    return {
      id: String(apt.id),
      title: displayTitle,
      start: startDate.toISOString(),
      end: endDate.toISOString(),
      extendedProps: {
        notes: apt.notes,
        customerName: apt.customer_name || 'Klant',
        serviceNames: apt.service_names || 'Geen specifieke diensten vermeld',
        totalPrice: apt.total_price,
        totalDuration: apt.total_duration
      }
    }
  })

  // Logout server action
  async function handleLogout() {
    'use server'
    const supabaseServer = await createClient()
    await supabaseServer.auth.signOut()
    redirect('/login')
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col items-center">
      
      {/* GLOBAL HEADER & NAVIGATION */}
      <header className="w-full bg-white border-b border-slate-200/80 px-12 py-5 flex items-center justify-between sticky top-0 z-50">
        <div className="font-black italic uppercase tracking-wider text-sm text-slate-900 select-none">
          TEST.
        </div>
        
        <div className="flex gap-8">
          <Link 
            href="?tab=agenda" 
            className={`text-[10px] font-black uppercase tracking-widest transition-all ${
              activeTab === 'agenda' ? 'text-black' : 'text-slate-400 hover:text-black'
            }`}
          >
            📅 Agenda
          </Link>
          <Link 
            href="?tab=profiel" 
            className={`text-[10px] font-black uppercase tracking-widest transition-all ${
              activeTab === 'profiel' ? 'text-black' : 'text-slate-400 hover:text-black'
            }`}
          >
            👤 Profiel
          </Link>
        </div>

        <form action={handleLogout}>
          <button 
            type="submit" 
            className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-black transition-all"
          >
            Logout
          </button>
        </form>
      </header>

      {/* DYNAMIC CONTENT CONTAINER */}
      <main className="w-full max-w-full px-12 py-6 md:py-12 flex flex-col gap-6">
        
        {activeTab === 'agenda' ? (
          <>
            <div>
              <h1 className="text-4xl font-black italic uppercase tracking-wider text-slate-900">
                Welkom terug, {empData.name}
              </h1>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
                Live overzicht van boekingen (Klik op een afspraak om de opmerking te lezen)
              </p>
            </div>
            <div className="w-full">
              <CalendarView appointments={formattedEvents} calendarRef={null} employeeId={empData.id} />
            </div>
          </>
        ) : (
          <>
            <div>
              <h1 className="text-4xl font-black italic uppercase tracking-wider text-slate-900">
                TEAM
              </h1>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
                BEHEER PERSONEEL & TIJDEN
              </p>
            </div>
            
            {/* Profiel Kaart */}
            <div className="bg-white p-8 rounded-[32px] border border-slate-100 shadow-[0_4px_40px_rgba(0,0,0,0.02)] max-w-xl w-full flex flex-col gap-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-slate-50 border border-slate-100 rounded-2xl flex items-center justify-center text-xl font-black italic uppercase text-slate-900">
                  {empData.name ? empData.name.charAt(0) : 'K'}
                </div>
                <div>
                  <h3 className="text-xl font-black italic uppercase text-slate-900">{empData.name}</h3>
                  <span className="inline-block mt-1 bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 rounded-md text-[10px] font-black italic uppercase text-emerald-600">
                    Actief
                  </span>
                </div>
              </div>
              
              <div className="h-px bg-slate-100 w-full" />
              
              <form action={async (formData: FormData) => {
                'use server'
                const supabaseServer = await createClient()
                const newName = formData.get('name') as string
                const startTime = formData.get('start_time') as string
                const endTime = formData.get('end_time') as string
                
                // Vang alle geselecteerde werkdagen op als getallen (0-6)
                const selectedDays = formData.getAll('working_days').map(Number)

                const { error: updateError } = await supabaseServer
                  .from('employees')
                  .update({ 
                    name: newName,
                    start_time: startTime,
                    end_time: endTime,
                    working_days: selectedDays
                  })
                  .eq('id', empData.id)

                if (updateError) {
                  console.error('Fout bij updaten profiel:', updateError.message)
                }

                revalidatePath('/employee/dashboard')
              }} className="flex flex-col gap-5">
                
                <div>
                  <label className="block text-[10px] font-black italic uppercase tracking-wider text-slate-400 mb-1.5">
                    Volledige Naam
                  </label>
                  <input 
                    type="text" 
                    name="name"
                    defaultValue={empData.name} 
                    className="w-full bg-slate-50/50 border border-slate-200/60 rounded-xl px-4 py-3 text-sm font-bold text-slate-800 focus:outline-none focus:border-black transition" 
                  />
                </div>

                {/* WERKDAGEN SELECTIE */}
                <div>
                  <label className="block text-[10px] font-black italic uppercase tracking-wider text-slate-400 mb-2">
                    Werkdagen
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {BESCHIKBARE_DAGEN.map((dag) => {
                      const isGeselecteerd = huidigeWerkdagen.includes(dag.id)
                      return (
                        <label 
                          key={dag.id} 
                          className="relative cursor-pointer select-none"
                        >
                          <input 
                            type="checkbox"
                            name="working_days"
                            value={dag.id}
                            defaultChecked={isGeselecteerd}
                            className="sr-only peer"
                          />
                          <div className="px-4 py-2.5 rounded-xl text-xs font-black uppercase transition-all bg-slate-50 border border-slate-200/60 text-slate-400 hover:bg-slate-100 peer-checked:bg-black peer-checked:border-black peer-checked:text-white peer-checked:shadow-sm">
                            {dag.label}
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black italic uppercase tracking-wider text-slate-400 mb-1.5">
                      Start Werktijd
                    </label>
                    <input 
                      type="time" 
                      name="start_time"
                      defaultValue={empData.start_time || "09:00"} 
                      className="w-full bg-slate-50/50 border border-slate-200/60 rounded-xl px-4 py-3 text-sm font-bold text-slate-800 focus:outline-none focus:border-black transition" 
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black italic uppercase tracking-wider text-slate-400 mb-1.5">
                      Eind Werktijd
                    </label>
                    <input 
                      type="time" 
                      name="end_time"
                      defaultValue={empData.end_time || "18:00"} 
                      className="w-full bg-slate-50/50 border border-slate-200/60 rounded-xl px-4 py-3 text-sm font-bold text-slate-800 focus:outline-none focus:border-black transition" 
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black italic uppercase tracking-wider text-slate-400 mb-1.5">
                    Sessie Duur
                  </label>
                  <input 
                    type="text" 
                    value="50 MIN" 
                    disabled 
                    className="w-full bg-slate-100 border border-slate-200/40 rounded-xl px-4 py-3 text-sm font-bold text-slate-400 cursor-not-allowed" 
                  />
                </div>

                <button 
                  type="submit" 
                  className="w-full mt-4 bg-black hover:bg-slate-900 text-white py-4 rounded-2xl text-xs font-black italic uppercase tracking-wider shadow-sm transition active:scale-[0.99]"
                >
                  Aanpassen
                </button>
              </form>
            </div>
          </>
        )}
      </main>
      <LiveToast />
    </div>
  )
}