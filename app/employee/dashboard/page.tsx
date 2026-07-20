'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client' // AANGEPAST: Gebruikt nu de juiste cookie client
import { useRouter } from 'next/navigation'

export default function EmployeeDashboard() {
  const [employee, setEmployee] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [dbError, setDbError] = useState<string | null>(null)
  const [isMounted, setIsMounted] = useState(false)
  const router = useRouter()
  
  const supabase = createClient()

  // --- FORMULIER STATE VOOR BEWERKEN ---
  const [name, setName] = useState('')
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('18:00')
  const [slotDuration, setSlotDuration] = useState(30)
  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5])

  useEffect(() => {
    setIsMounted(true)

    async function loadEmployeeData() {
      // 1. Verkrijg sessie via cookies
      const { data: { session }, error: authError } = await supabase.auth.getSession()
      
      if (authError || !session?.user) {
        router.replace('/login')
        return
      }

      // 2. Query medewerkerdata
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle()

      if (error) {
        setDbError(`Database fout: ${error.message}`)
        setLoading(false)
        return
      }

      if (!data) {
        setDbError(`Geen kapperprofiel gevonden voor User ID: ${session.user.id}.`)
        setLoading(false)
        return
      }

      // 3. Vul states bij succes
      setEmployee(data)
      setName(data.name || '')
      setStartTime(data.start_time || '09:00')
      setEndTime(data.end_time || '18:00')
      setSlotDuration(data.slot_duration || 30)
      setWorkingDays(data.working_days || [])
      
      setLoading(false)
    }

    loadEmployeeData()
  }, [router, supabase.auth])

  const handleSave = async () => {
    if (!name) return alert('Vul een naam in.')

    try {
      const { error } = await supabase
        .from('employees')
        .update({
          name: name,
          start_time: startTime,
          end_time: endTime,
          slot_duration: Number(slotDuration),
          working_days: workingDays
        })
        .eq('id', employee.id)

      if (error) throw error
      
      setIsModalOpen(false)
      
      // Herlaad data via Supabase ipv window.location
      const { data } = await supabase.from('employees').select('*').eq('id', employee.id).single()
      if (data) setEmployee(data)
    } catch (e: any) {
      alert(`Fout bij opslaan: ${e.message}`)
    }
  }

  const toggleDay = (day: number) => {
    setWorkingDays(prev => 
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]
    )
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.refresh()
    router.replace('/login')
  }

  if (!isMounted || loading) {
    return <div className="p-20 text-center font-black italic uppercase text-slate-300 bg-[#F8FAFC] min-h-screen">Agenda laden...</div>
  }

  if (dbError) {
    return (
      <main className="w-full min-h-screen bg-[#F8FAFC] flex flex-col justify-center items-center text-black p-6 font-sans">
        <div className="max-w-md text-center bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
          <p className="font-black uppercase tracking-wider text-xs mb-4 text-red-500">Koppeling Mislukt</p>
          <p className="text-sm font-medium text-slate-600 mb-6">{dbError}</p>
          <button onClick={handleLogout} className="bg-black text-white px-8 py-4 rounded-[1.5rem] font-black text-[10px] uppercase tracking-widest transition-all w-full">
            Terug naar Login
          </button>
        </div>
      </main>
    )
  }

  return (
    <div className="w-full min-h-screen bg-[#F8FAFC] text-black font-sans selection:bg-black selection:text-white">
      <nav className="w-full bg-white border-b border-slate-100 px-12 py-6 flex justify-between items-center shadow-sm">
        <span className="font-black italic uppercase tracking-tighter text-xl">Black & White.</span>
        <button onClick={handleLogout} className="bg-slate-100 text-slate-700 px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-black hover:text-white transition-all">
          Logout ✕
        </button>
      </nav>

      <main className="max-w-[1600px] mx-auto p-12">
        <div className="mb-14">
          <h1 className="text-6xl font-black italic uppercase tracking-tighter leading-none mb-2">
            Hi, {employee?.name}
          </h1>
          <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.3em]">Jouw Persoonlijke Agenda</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="bg-white p-10 rounded-[3rem] shadow-sm border border-slate-100 flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-black text-slate-300 uppercase tracking-[0.25em] block mb-6">Jouw Rooster</span>
              
              <div className="flex items-center gap-6 mb-8">
                <div className="bg-black w-16 h-16 rounded-[1.5rem] flex items-center justify-center text-2xl font-black italic text-white shadow-md">
                  {employee?.name?.charAt(0).toUpperCase()}
                </div>
                <div>
                  <span className="text-2xl font-black italic uppercase text-black tracking-tighter block leading-tight">{employee?.name}</span>
                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 tracking-wider inline-block mt-1">
                    Actief ingelogd
                  </span>
                </div>
              </div>

              <div className="space-y-4 border-t border-slate-50 pt-6">
                <div className="flex justify-between items-center text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  <span>Werktijden:</span> 
                  <span className="font-bold text-black text-xs italic">{employee?.start_time?.substring(0, 5)} - {employee?.end_time?.substring(0, 5)}</span>
                </div>
                <div className="flex justify-between items-center text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  <span>Sessieduur:</span> 
                  <span className="font-bold text-black text-xs italic">{employee?.slot_duration} min</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 mt-6 pt-6 border-t border-slate-50">
              {['Zo', 'Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za'].map((dag, index) => {
                const werktOpDag = employee?.working_days?.includes(index)
                return (
                  <span 
                    key={dag} 
                    className={`text-[8px] font-black uppercase px-3 py-1.5 rounded-xl border transition-all ${
                      werktOpDag 
                        ? 'bg-black text-white border-black shadow-sm' 
                        : 'bg-transparent text-slate-200 border-slate-100'
                    }`}
                  >
                    {dag}
                  </span>
                )
              })}
            </div>

            <button 
              onClick={() => setIsModalOpen(true)} 
              className="w-full bg-black text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-900 transition-all mt-8 shadow-md"
            >
              Mijn tijden aanpassen
            </button>
          </div>

          <div className="lg:col-span-2 bg-white p-10 rounded-[3rem] shadow-sm border border-slate-100 min-h-[500px]">
            <div className="flex justify-between items-center mb-8">
              <span className="text-[10px] font-black text-slate-300 uppercase tracking-[0.25em]">Afspraken voor vandaag</span>
              <span className="text-[10px] font-black text-black uppercase bg-slate-100 px-4 py-2 rounded-full tracking-wider">
                {new Date().toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'short' })}
              </span>
            </div>
            
            <div className="flex flex-col items-center justify-center h-[350px] border-2 border-dashed border-slate-100 rounded-[2rem] bg-slate-50/30">
              <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] text-center">Nog geen afspraken ingepland voor deze shift</p>
            </div>
          </div>
        </div>
      </main>

      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/60 backdrop-blur-xl">
          <div className="bg-white w-full max-w-lg rounded-[3rem] p-12 shadow-2xl overflow-y-auto max-h-[90vh]">
            <h2 className="text-4xl font-black italic uppercase tracking-tighter text-black mb-8 text-center">Profiel Bijwerken</h2>
            
            <div className="space-y-6 mb-10 text-black">
              <div>
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-2 ml-4">Naam</label>
                <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full bg-slate-100 border-none rounded-[1.5rem] p-5 text-lg font-black italic outline-none focus:ring-2 focus:ring-black" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-2 ml-4">Starttijd</label>
                  <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className="w-full bg-slate-100 border-none rounded-[1.5rem] p-5 font-black outline-none" />
                </div>
                <div>
                  <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-2 ml-4">Eindtijd</label>
                  <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className="w-full bg-slate-100 border-none rounded-[1.5rem] p-5 font-black outline-none" />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-2 ml-4">Sessie Duur (minuten)</label>
                <input type="number" value={slotDuration} onChange={e => setSlotDuration(Number(e.target.value))} className="w-full bg-slate-100 border-none rounded-[1.5rem] p-5 font-black outline-none" />
              </div>

              <div>
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-4 ml-4">Werkdagen</label>
                <div className="flex gap-1">
                  {['Zo', 'Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za'].map((d, i) => (
                    <button key={i} type="button" onClick={() => toggleDay(i)} className={`flex-1 p-3 rounded-xl border font-black text-[10px] transition-all ${workingDays.includes(i) ? 'bg-black border-black text-white shadow-sm' : 'bg-white border-slate-100 text-slate-300'}`}>
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button onClick={handleSave} className="w-full bg-black text-white p-6 rounded-[1.5rem] font-black text-[12px] uppercase tracking-widest shadow-xl hover:bg-slate-900 transition-all">
              Wijzigingen Opslaan
            </button>
            <button type="button" onClick={() => setIsModalOpen(false)} className="w-full text-slate-400 mt-4 font-black text-[10px] uppercase tracking-widest text-center block">Annuleren</button>
          </div>
        </div>
      )}
    </div>
  )
}