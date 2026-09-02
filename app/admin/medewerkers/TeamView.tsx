'use client'
import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { showLiveToast } from '@/components/LiveToast'

export default function TeamView({ salonId }: { salonId: string }) {
  const [employees, setEmployees] = useState<any[]>([])
  const [invitations, setInvitations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isNewEmployee, setIsNewEmployee] = useState(false)
  
  // --- FORMULIER STATE ---
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('') // NIEUW: Voor het uitnodigen
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('18:00')
  const [slotDuration, setSlotDuration] = useState(30)
  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5])
  const [isActive, setIsActive] = useState(true)
  const [isSending, setIsSending] = useState(false)

  const supabase = createClient()

  useEffect(() => {
    if (salonId) {
      loadTeamData()
    }
  }, [salonId])

  // Realtime: luister naar employees en salon_invitations wijzigingen
  useEffect(() => {
    if (!salonId) return

    const channel = supabase
      .channel(`team-changes-salon-${salonId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'employees', filter: `salon_id=eq.${salonId}` },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            showLiveToast('Medewerker toegevoegd', payload.new?.name ? `${payload.new.name} is toegevoegd aan het team` : 'Nieuw teamlid toegevoegd', '👥')
          } else if (payload.eventType === 'DELETE') {
            showLiveToast('Medewerker verwijderd', 'Een teamlid is verwijderd', '🗑️')
          } else {
            showLiveToast('Team bijgewerkt', 'Medewerkergegevens zijn gewijzigd', '✏️')
          }
          loadTeamData()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'salon_invitations', filter: `salon_id=eq.${salonId}` },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            showLiveToast('Uitnodiging verstuurd', payload.new?.email ? `Uitnodiging naar ${payload.new.email}` : 'Nieuwe uitnodiging aangemaakt', '✉️')
          } else if (payload.eventType === 'UPDATE') {
            showLiveToast('Uitnodiging geaccepteerd', 'Een medewerker heeft de uitnodiging geaccepteerd', '✅')
          } else {
            showLiveToast('Uitnodiging bijgewerkt', 'Uitnodigingsstatus gewijzigd', '📋')
          }
          loadTeamData()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [salonId])

  const loadTeamData = async () => {
    const supabase = createClient()
    
    // 1. Haal actieve medewerkers op
    const { data: empData, error: empError } = await supabase
      .from('employees')
      .select('id, name, start_time, end_time, slot_duration, working_days, is_active, salon_id')
      .eq('salon_id', salonId)
    
    if (empError) console.error('Fout bij ophalen team:', empError.message)

    // 2. Haal openstaande uitnodigingen op
    const { data: inviteData, error: inviteError } = await supabase
      .from('salon_invitations')
      .select('id, name, email, status')
      .eq('salon_id', salonId)
      .eq('status', 'pending')

    if (inviteError) console.error('Fout bij ophalen uitnodigingen:', inviteError.message)

    const activeEmployees = empData || []
    const pendingInvites = inviteData || []

    // Filter uitnodigingen op client-niveau dubbel voor de zekerheid
    const activeNames = new Set(activeEmployees.map(emp => emp.name?.toLowerCase().trim()))
    const filteredInvitations = pendingInvites.filter(invite => !activeNames.has(invite.name?.toLowerCase().trim()))

    setEmployees(activeEmployees)
    setInvitations(filteredInvitations)
    setLoading(false)
  }

  const openCreateModal = () => {
    setIsNewEmployee(true)
    setSelectedId(null)
    setName('')
    setEmail('') // Reset e-mail
    setStartTime('09:00')
    setEndTime('18:00')
    setSlotDuration(30)
    setWorkingDays([1, 2, 3, 4, 5])
    setIsActive(true)
    setIsModalOpen(true)
  }

  const openEditModal = (emp: any) => {
    setIsNewEmployee(false)
    setSelectedId(emp.id)
    setName(emp.name || '')
    setEmail('') 
    setStartTime(emp.start_time || '09:00')
    setEndTime(emp.end_time || '18:00')
    setSlotDuration(emp.slot_duration || 30)
    setWorkingDays(emp.working_days || [])
    setIsActive(emp.is_active ?? true)
    setIsModalOpen(true)
  }

  const handleSave = async () => {
    if (!name) return alert('Vul een naam in.')
    
    // Als het een nieuwe kapper is, is een e-mail verplicht voor de uitnodiging
    if (isNewEmployee && !email) return alert('Vul een e-mailadres in om de uitnodiging te sturen.')

    const supabase = createClient()

    if (isNewEmployee) {
      setIsSending(true)
      try {
        const token = crypto.randomUUID()

        // 1. Maak de uitnodiging aan in de database
        const { error: inviteError } = await supabase
          .from('salon_invitations')
          .insert([
            {
              salon_id: salonId,
              email: email.trim().toLowerCase(),
              name: name,
              token: token,
              status: 'pending'
            }
          ])

        if (inviteError) throw inviteError

        // 2. Stuur de e-mail via jouw API-route (Resend integration)
        const res = await fetch('/api/send-invite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            name: name,
            token: token
          })
        })

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          console.error('E-mail verzenden via API mislukt:', errData.error || res.statusText)
          alert(`Fout bij versturen uitnodigingsmail: ${errData.error || 'Check je .env.local / server logs'}`)
        }

        setIsModalOpen(false)
        loadTeamData()
      } catch (e: any) {
        alert(`Fout bij uitnodigen: ${e.message}`)
      } finally {
        setIsSending(false)
      }
    } else {
      // Bestaande medewerker aanpassen
      const payload = {
        name: name,
        start_time: startTime,
        end_time: endTime,
        slot_duration: Number(slotDuration),
        working_days: workingDays,
        is_active: isActive
      }

      try {
        const { error } = await supabase.from('employees').update(payload).eq('id', selectedId)
        if (error) throw error
        
        setIsModalOpen(false)
        loadTeamData()
      } catch (e: any) {
        alert(`Fout bij opslaan: ${e.message}`)
      }
    }
  }

  const handleDelete = async () => {
    if (!selectedId || !confirm(`Verwijder kapper ${name}?`)) return
    const supabase = createClient()
    try {
      const { error } = await supabase.from('employees').delete().eq('id', selectedId)
      if (error) throw error
      setIsModalOpen(false)
      loadTeamData()
    } catch (e: any) {
      alert(`Fout: ${e.message}`)
    }
  }

  const handleCancelInvitation = async (id: string, inviteName: string) => {
    if (!confirm(`Wil je de uitnodiging voor ${inviteName} intrekken?`)) return
    const supabase = createClient()
    try {
      const { error } = await supabase.from('salon_invitations').delete().eq('id', id)
      if (error) throw error
      loadTeamData()
    } catch (e: any) {
      alert(`Fout bij annuleren: ${e.message}`)
    }
  }

  const toggleDay = (day: number) => {
    setWorkingDays(prev => 
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]
    )
  }

  if (loading) return <div className="p-20 text-center font-black italic uppercase text-slate-300">Laden...</div>

  return (
    <main className="p-8 max-w-7xl mx-auto bg-[#F8FAFC] min-h-screen">
      <div className="flex justify-between items-end mb-10">
        <div>
          <h1 className="text-6xl font-black italic uppercase tracking-tighter leading-none mb-2 text-black">Team</h1>
          <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.3em]">Beheer personeel & tijden</p>
        </div>
        <button onClick={openCreateModal} className="bg-black text-white px-10 py-5 rounded-[2rem] font-black text-[11px] uppercase tracking-widest shadow-2xl hover:scale-105 transition-all">
          + Voeg Kapper Toe
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        
        {/* OPENSTAANDE UITNODIGINGEN (PENDING) */}
        {invitations.map(invite => (
          <div key={invite.id} className="bg-white p-8 rounded-[3rem] shadow-sm border border-slate-50 flex flex-col justify-between group opacity-75">
            <div>
              <div className="flex items-center gap-6 mb-6">
                <div className="bg-amber-50 w-16 h-16 rounded-[1.2rem] flex items-center justify-center text-2xl font-black italic text-amber-500">
                  {invite.name?.charAt(0).toUpperCase()}
                </div>
                <div>
                  <span className="text-2xl font-black italic uppercase text-black tracking-tighter block">{invite.name}</span>
                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                    In Afwachting
                  </span>
                </div>
              </div>
              
              <div className="space-y-2 mb-4 border-t border-slate-50 pt-4">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex flex-col gap-1 text-black">
                  <span>Genodigd via e-mail:</span>
                  <span className="font-bold text-slate-600 lowercase">{invite.email}</span>
                </p>
              </div>
            </div>
            
            <button onClick={() => handleCancelInvitation(invite.id, invite.name)} className="bg-slate-100 text-slate-500 w-full py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-red-50 hover:text-red-500 transition-all mt-8">
              Uitnodiging intrekken
            </button>
          </div>
        ))}

        {/* ACTIEVE MEDEWERKERS */}
        {employees.map(employee => (
          <div key={employee.id} className="bg-white p-8 rounded-[3rem] shadow-sm border border-slate-50 flex flex-col justify-between group">
            <div>
              <div className="flex items-center gap-6 mb-6">
                <div className="bg-slate-50 w-16 h-16 rounded-[1.2rem] flex items-center justify-center text-2xl font-black italic text-black">
                  {employee.name?.charAt(0).toUpperCase()}
                </div>
                <div>
                  <span className="text-2xl font-black italic uppercase text-black tracking-tighter block">{employee.name}</span>
                  <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${employee.is_active ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                    {employee.is_active ? 'Actief' : 'Inactief'}
                  </span>
                </div>
              </div>
              
              <div className="space-y-2 mb-4 border-t border-slate-50 pt-4">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex justify-between text-black">
                  <span>Werktijden:</span> <span className="font-bold">{employee.start_time} - {employee.end_time}</span>
                </p>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex justify-between text-black">
                  <span>Sessie:</span> <span className="font-bold">{employee.slot_duration} min</span>
                </p>
              </div>

              <div className="flex flex-wrap gap-1 mb-8">
                {['Zo', 'Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za'].map((dag, index) => {
                  const werktOpDezeDag = employee.working_days?.includes(index)
                  return (
                    <span 
                      key={dag} 
                      className={`text-[8px] font-black uppercase px-2 py-1 rounded-md border transition-all ${
                        werktOpDezeDag 
                          ? 'bg-black text-white border-black' 
                          : 'bg-transparent text-slate-200 border-slate-50'
                      }`}
                    >
                      {dag}
                    </span>
                  )
                })}
              </div>
            </div>
            
            <button onClick={() => openEditModal(employee)} className="bg-black text-white w-full py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-emerald-500 transition-all">
              Aanpassen
            </button>
          </div>
        ))}
      </div>

      {/* MODAL (TOEVOEGEN / BEWERKEN) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/60 backdrop-blur-xl">
          <div className="bg-white w-full max-w-lg rounded-[4rem] p-12 shadow-2xl overflow-y-auto max-h-[90vh]">
            <h2 className="text-4xl font-black italic uppercase tracking-tighter text-black mb-8 text-center">
              {isNewEmployee ? 'Kapper Uitnodigen' : 'Bewerk Profiel'}
            </h2>
            
            <div className="space-y-6 mb-10 text-black">
              <div>
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-2 ml-4">Naam</label>
                <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full bg-slate-100 border-none rounded-[2rem] p-5 text-lg font-black italic outline-none focus:ring-2 focus:ring-black" placeholder="Naam van de kapper" />
              </div>

              {/* NIEUW: E-mailveld wordt alleen getoond bij een NIEUWE kapper */}
              {isNewEmployee && (
                <div>
                  <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-2 ml-4">E-mailadres</label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full bg-slate-100 border-none rounded-[2rem] p-5 text-lg font-black outline-none focus:ring-2 focus:ring-black" placeholder="kapper@email.com" required />
                </div>
              )}

              {/* Werktijden en sessieduur hoeven pas ingesteld te worden als ze de uitnodiging accepteren, 
                  maar we verbergen ze niet zodat het formulier intact blijft */}
              {!isNewEmployee && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-2 ml-4">Starttijd</label>
                      <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className="w-full bg-slate-100 border-none rounded-[2rem] p-5 font-black outline-none" />
                    </div>
                    <div>
                      <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-2 ml-4">Eindtijd</label>
                      <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className="w-full bg-slate-100 border-none rounded-[2rem] p-5 font-black outline-none" />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-2 ml-4">Sessie Duur (minuten)</label>
                    <input type="number" value={slotDuration} onChange={e => setSlotDuration(Number(e.target.value))} className="w-full bg-slate-100 border-none rounded-[2rem] p-5 font-black outline-none" />
                  </div>

                  <div>
                    <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-4 ml-4">Werkdagen</label>
                    <div className="flex gap-1">
                      {['Zo', 'Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za'].map((d, i) => (
                        <button key={i} type="button" onClick={() => toggleDay(i)} className={`flex-1 p-3 rounded-xl border-2 font-black text-[10px] transition-all ${workingDays.includes(i) ? 'bg-black border-black text-white' : 'bg-white border-slate-100 text-slate-300'}`}>
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between px-4 py-2">
                    <span className="text-[11px] font-black text-slate-500 uppercase tracking-widest">Medewerker is actief</span>
                    <button type="button" onClick={() => setIsActive(!isActive)} className={`w-12 h-6 rounded-full transition-colors relative ${isActive ? 'bg-emerald-500' : 'bg-slate-300'}`}>
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${isActive ? 'right-1' : 'left-1'}`} />
                    </button>
                  </div>
                </>
              )}
            </div>

            <button onClick={handleSave} disabled={isSending} className="w-full bg-black text-white p-6 rounded-[2rem] font-black text-[12px] uppercase tracking-widest shadow-2xl hover:bg-emerald-600 transition-all disabled:bg-slate-400">
              {isSending ? 'Uitnodiging versturen...' : isNewEmployee ? 'Verstuur Uitnodiging' : 'Wijzigingen Opslaan'}
            </button>
            <button type="button" onClick={() => setIsModalOpen(false)} className="w-full text-slate-400 mt-4 font-black text-[10px] uppercase tracking-widest">Annuleren</button>
            {!isNewEmployee && (
              <button type="button" onClick={handleDelete} className="w-full text-red-400 mt-6 font-black text-[9px] uppercase tracking-[0.2em] hover:text-red-600">✕ Verwijder Medewerker</button>
            )}
          </div>
        </div>
      )}
    </main>
  )
}