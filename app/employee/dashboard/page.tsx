import { Translated } from '@/components/LanguageProvider'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import Link from 'next/link'
import CalendarView from './CalendarView'
import LiveToast from '@/components/LiveToast'
import { isName } from '@/lib/inputValidation'
import ProfilePhoto from '@/app/admin/ProfilePhoto'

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
  searchParams: Promise<{ tab?: string; status?: string }>
}) {
  const supabase = await createClient()
  const { tab, status } = await searchParams
  const activeTab = tab || 'agenda'

  // 1. Controleer of de gebruiker is ingelogd
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    redirect('/login')
  }

  // 2. Haal de medewerkergegevens op (inclusief working_days)
  const { data: empData, error: empError } = await supabase
    .from('employees')
    .select('id,salon_id,name,start_time,end_time,slot_duration,working_days,salons(name)')
    .eq('is_active', true)
    .eq('user_id', user.id)
    .single()

  if (empError || !empData) {
    return (
      <div className="min-h-screen bg-[var(--bg)] p-8 text-center text-red-300">
        <Translated value={"Geen medewerkersprofiel gevonden."} />
      </div>
    )
  }

  // Zorg dat de huidige werkdagen veilig als array van nummers worden uitgelezen
  const huidigeWerkdagen: number[] = Array.isArray(empData.working_days)
    ? empData.working_days.map(Number)
    : []

  const salon = Array.isArray(empData.salons) ? empData.salons[0] : empData.salons

  // Logout server action
  async function handleLogout() {
    'use server'
    const supabaseServer = await createClient()
    await supabaseServer.auth.signOut()
    redirect('/login')
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col items-center">
      
      {/* GLOBAL HEADER & NAVIGATION */}
      <header className="w-full bg-[var(--surface)] border-b border-[var(--line)] px-4 md:px-8 py-5 flex items-center justify-between sticky top-0 z-50">
        <div className="font-semibold text-sm text-[var(--text)] select-none">
          {salon?.name || empData.name}
        </div>
        
        <div className="flex gap-3 sm:gap-6">
          <Link 
            href="?tab=agenda" 
            className={`text-xs font-semibold transition-all ${
              activeTab === 'agenda' ? 'text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <Translated value={"Agenda"} />
          </Link>
          <Link 
            href="?tab=profiel" 
            className={`text-xs font-semibold transition-all ${
              activeTab === 'profiel' ? 'text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <Translated value={"Profiel"} />
          </Link>
        </div>

        <form action={handleLogout}>
          <button 
            type="submit" 
            className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] transition-all"
          >
            <Translated value={"Uitloggen"} />
          </button>
        </form>
      </header>

      {/* DYNAMIC CONTENT CONTAINER */}
      <main className="w-full max-w-full px-4 md:px-8 py-6 md:py-12 flex flex-col gap-6">
        
        {activeTab === 'agenda' ? (
          <>
            <div>
              <h1 className="text-2xl font-semibold text-[var(--text)]">
                <Translated value={"Welkom terug,"} /> {empData.name}
              </h1>
              <p className="text-xs font-bold text-[var(--muted)] mt-1">
                <Translated value={"Live overzicht van boekingen (Klik op een afspraak om de opmerking te lezen)"} />
              </p>
            </div>
            <div className="w-full">
              <CalendarView employeeId={empData.id} startTime={empData.start_time} endTime={empData.end_time}
                slotDuration={empData.slot_duration} />
            </div>
          </>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-semibold text-[var(--text)]">
                <Translated value={"Profiel"} />
              </h1>
              <p className="text-xs font-bold text-[var(--muted)] mt-1">
                <Translated value={"Beheer je naam, foto en werktijden"} />
              </p>
            </div>
            
            {/* Profiel Kaart */}
            <div className="bg-[var(--surface)] p-8 rounded-lg border border-[var(--line)] shadow-[0_4px_40px_rgba(0,0,0,0.02)] max-w-xl w-full flex flex-col gap-6">
              <div>
                <h3 className="text-xl font-semibold text-[var(--text)]">{empData.name}</h3>
                <span className="inline-block mt-1 bg-[var(--raised)] border border-[var(--line)] px-2.5 py-0.5 rounded-md text-xs font-semibold text-[var(--text)]">
                  <Translated value={"Actief"} />
                </span>
              </div>
              <ProfilePhoto name={empData.name ?? 'Medewerker'} />
              
              <div className="h-px bg-[var(--raised)] w-full" />
              
              {status === 'invalid' && <p role="alert"><Translated value={"Controleer je naam, begin- en eindtijd en sessieduur."} /></p>}
              {status === 'error' && <p role="alert"><Translated value={"Je profiel kon niet worden opgeslagen."} /></p>}
              {status === 'saved' && <p role="status"><Translated value={"Je profiel is opgeslagen."} /></p>}
              <form action={async (formData: FormData) => {
                'use server'
                const supabaseServer = await createClient()
                const { data: { user: account } } = await supabaseServer.auth.getUser()
                if (!account) redirect('/login')
                const newName = String(formData.get('name') ?? '').trim()
                const startTime = String(formData.get('start_time') ?? '')
                const endTime = String(formData.get('end_time') ?? '')
                const slotDuration = Number(formData.get('slot_duration'))
                const selectedDays = formData.getAll('working_days').map(Number)
                const clockFormat = /^(?:[01]\d|2[0-3]):[0-5]\d$/
                if (!isName(newName) || !clockFormat.test(startTime) || !clockFormat.test(endTime) || startTime >= endTime ||
                  !Number.isInteger(slotDuration) || slotDuration < 1 || slotDuration > 1440 ||
                  selectedDays.length > 7 || new Set(selectedDays).size !== selectedDays.length ||
                  selectedDays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
                  redirect('/employee/dashboard?tab=profiel&status=invalid')
                }

                const { error: updateError } = await supabaseServer
                  .from('employees')
                  .update({ 
                    name: newName,
                    start_time: startTime,
                    end_time: endTime,
                    slot_duration: slotDuration,
                    working_days: selectedDays
                  })
                  .eq('id', empData.id)
                  .eq('user_id', account.id)
                  .eq('is_active', true)
                  .select('id')
                  .single()
                if (updateError) redirect('/employee/dashboard?tab=profiel&status=error')
                revalidatePath('/employee/dashboard')
                redirect('/employee/dashboard?tab=profiel&status=saved')
              }} className="flex flex-col gap-5">
                
                <div>
                  <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                    <Translated value={"Volledige Naam"} />
                  </label>
                  <input 
                    type="text" 
                    name="name" required
                    defaultValue={empData.name} 
                    className="w-full bg-[var(--raised)] border border-[var(--line)] rounded-lg px-4 py-3 text-sm font-bold text-[var(--text)] focus:outline-none focus:border-[var(--accent)] transition"
                  />
                </div>

                {/* WERKDAGEN SELECTIE */}
                <div>
                  <label className="block text-xs font-semibold text-[var(--muted)] mb-2">
                    <Translated value={"Werkdagen"} />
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
                          <div className="px-4 py-2.5 rounded-lg text-xs font-semibold transition-all bg-[var(--raised)] border border-[var(--line)] text-[var(--muted)] hover:bg-[var(--raised)] peer-checked:bg-[var(--accent)] peer-checked:border-[var(--accent)] peer-checked:text-[var(--accent-ink)] peer-checked:shadow-sm">
                            {dag.label}
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                      <Translated value={"Start Werktijd"} />
                    </label>
                    <input 
                      type="time" 
                      name="start_time" required
                      defaultValue={empData.start_time?.slice(0, 5)}
                      className="w-full bg-[var(--raised)] border border-[var(--line)] rounded-lg px-4 py-3 text-sm font-bold text-[var(--text)] focus:outline-none focus:border-[var(--accent)] transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                      <Translated value={"Eind Werktijd"} />
                    </label>
                    <input 
                      type="time" 
                      name="end_time" required
                      defaultValue={empData.end_time?.slice(0, 5)}
                      className="w-full bg-[var(--raised)] border border-[var(--line)] rounded-lg px-4 py-3 text-sm font-bold text-[var(--text)] focus:outline-none focus:border-[var(--accent)] transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                    <Translated value={"Sessieduur in minuten"} />
                  </label>
                  <input 
                    type="number" min={1} max={1440} required
                    name="slot_duration"
                    defaultValue={empData.slot_duration}
                    className="w-full bg-[var(--raised)] border border-[var(--line)] rounded-lg px-4 py-3 text-sm font-bold text-[var(--text)]"
                  />
                </div>

                <button 
                  type="submit" 
                  className="w-full mt-4 bg-[var(--accent)] hover:bg-[#f1dabf] text-[var(--accent-ink)] py-4 rounded-lg text-xs font-semibold shadow-sm transition active:scale-[0.99]"
                >
                  <Translated value={"Aanpassen"} />
                </button>
              </form>
            </div>
          </>
        )}
      </main>
      <LiveToast salonId={empData.salon_id} />
    </div>
  )
}
