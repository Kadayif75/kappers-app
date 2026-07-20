'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, format } from 'date-fns'

type ViewMode = 'day' | 'week' | 'month'

export default function EmployeeDashboardPage() {
  const [employee, setEmployee] = useState<any>(null)
  const [appointments, setAppointments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('day')
  const [currentDate, setCurrentDate] = useState<Date>(new Date())

  useEffect(() => {
    loadEmployeeAndAppointments()
  }, [viewMode, currentDate])

  const loadEmployeeAndAppointments = async () => {
    const supabase = createClient()
    
    // 1. Haal de ingelogde gebruiker op uit de authenticatie
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    
    if (authError || !user) {
      console.error('Niet ingelogd of fout bij ophalen gebruiker')
      setLoading(false)
      return
    }

    // 2. Zoek de bijbehorende medewerker in de employees tabel
    let { data: empData } = await supabase
      .from('employees')
      .select('id, name, salon_id')
      .eq('id', user.id)
      .maybeSingle()

    if (!empData) {
      const { data: empByUserId } = await supabase
        .from('employees')
        .select('id, name, salon_id')
        .eq('user_id', user.id)
        .maybeSingle()
      empData = empByUserId
    }

    if (!empData && user.email) {
      const { data: empByEmail } = await supabase
        .from('employees')
        .select('id, name, salon_id')
        .eq('email', user.email)
        .maybeSingle()
      empData = empByEmail
    }

    if (!empData) {
      console.error('Medewerker niet gevonden in employees tabel')
      setLoading(false)
      return
    }

    setEmployee(empData)

    // 3. Bereken het datumbereik
    let startDate: Date
    let endDate: Date

    if (viewMode === 'day') {
      startDate = startOfDay(currentDate)
      endDate = endOfDay(currentDate)
    } else if (viewMode === 'week') {
      startDate = startOfWeek(currentDate, { weekStartsOn: 1 })
      endDate = endOfWeek(currentDate, { weekStartsOn: 1 })
    } else {
      startDate = startOfMonth(currentDate)
      endDate = endOfMonth(currentDate)
    }

    // 4. Haal alle afspraken op (service_name is verwijderd uit de select om de error op te lossen)
    const { data: aptData, error: aptError } = await supabase
      .from('appointments')
      .select('id, start_time, end_time, customer_name, status')
      .eq('employee_id', empData.id)
      .gte('start_time', startDate.toISOString())
      .lte('start_time', endDate.toISOString())
      .order('start_time', { ascending: true })

    if (aptError) {
      console.error('Fout bij ophalen afspraken:', aptError.message)
    } else {
      setAppointments(aptData || [])
    }

    setLoading(false)
  }

  const handlePrevious = () => {
    setCurrentDate(prev => {
      const d = new Date(prev)
      if (viewMode === 'day') d.setDate(d.getDate() - 1)
      if (viewMode === 'week') d.setDate(d.getDate() - 7)
      if (viewMode === 'month') d.setMonth(d.getMonth() - 1)
      return d
    })
  }

  const handleNext = () => {
    setCurrentDate(prev => {
      const d = new Date(prev)
      if (viewMode === 'day') d.setDate(d.getDate() + 1)
      if (viewMode === 'week') d.setDate(d.getDate() + 7)
      if (viewMode === 'month') d.setMonth(d.getMonth() + 1)
      return d
    })
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    window.location.href = '/login'
  }

  if (loading) return <div className="p-20 text-center font-black italic uppercase text-slate-300">Dashboard laden...</div>

  if (!employee) {
    return (
      <div className="p-20 text-center text-black bg-[#F8FAFC] min-h-screen flex flex-col items-center justify-center">
        <h1 className="text-2xl font-bold">Toegang Geweigerd</h1>
        <button onClick={handleLogout} className="mt-6 bg-black text-white px-6 py-3 rounded-xl font-bold uppercase text-xs">Uitloggen</button>
      </div>
    )
  }

  return (
    <main className="p-8 w-full bg-[#F8FAFC] min-h-screen text-black">
      {/* BOVENBALK / NAVBAR */}
      <div className="flex justify-between items-center mb-12 w-full">
        <div>
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Kapper Dashboard</span>
          <h1 className="text-4xl font-black italic uppercase tracking-tighter leading-none mt-1">Welkom, {employee.name}</h1>
        </div>
        <button onClick={handleLogout} className="bg-white border border-slate-200 text-slate-500 hover:text-red-500 px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all shadow-sm">
          Uitloggen ✕
        </button>
      </div>

      {/* FILTERBALK & DATUM SELECTIE */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-white p-6 rounded-[2.5rem] shadow-sm border border-slate-50 gap-4 mb-8 w-full">
        <div>
          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">Geselecteerde Periode</span>
          <h2 className="text-2xl font-black italic uppercase tracking-tight text-black mt-0.5">
            {viewMode === 'day' && format(currentDate, 'dd MMMM yyyy')}
            {viewMode === 'week' && `Week ${format(currentDate, 'w - yyyy')}`}
            {viewMode === 'month' && format(currentDate, 'MMMM yyyy')}
          </h2>
        </div>

        {/* Schakelaar voor modus */}
        <div className="flex bg-slate-100 p-1.5 rounded-[1.8rem] border border-slate-200/60 w-full md:w-auto">
          {(['day', 'week', 'month'] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={`flex-1 md:flex-none px-6 py-3 rounded-[1.4rem] font-black text-[10px] uppercase tracking-wider transition-all ${
                viewMode === mode 
                  ? 'bg-black text-white shadow-md' 
                  : 'text-slate-400 hover:text-black'
              }`}
            >
              {mode === 'day' && 'Dag'}
              {mode === 'week' && 'Week'}
              {mode === 'month' && 'Maand'}
            </button>
          ))}
        </div>
      </div>

      {/* BLADER NAVIGATIE */}
      <div className="flex items-center gap-3 mb-8 w-full">
        <button onClick={handlePrevious} className="bg-white border border-slate-200/80 px-5 py-3 rounded-2xl font-black text-[11px] uppercase tracking-wider hover:bg-slate-50 transition-all text-slate-600 shadow-sm">
          ← Vorige
        </button>
        <button onClick={() => setCurrentDate(new Date())} className="bg-white border border-slate-200/80 px-5 py-3 rounded-2xl font-black text-[11px] uppercase tracking-wider hover:bg-slate-50 transition-all text-slate-600 shadow-sm">
          Vandaag
        </button>
        <button onClick={handleNext} className="bg-white border border-slate-200/80 px-5 py-3 rounded-2xl font-black text-[11px] uppercase tracking-wider hover:bg-slate-50 transition-all text-slate-600 shadow-sm">
          Volgende →
        </button>
      </div>

      {/* AFSPRAKEN OVERZICHT */}
      {appointments.length === 0 ? (
        <div className="bg-white py-20 text-center rounded-[3rem] border border-slate-100 text-slate-300 font-black italic uppercase tracking-widest text-sm shadow-sm w-full">
          Geen afspraken gepland voor deze periode
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 w-full">
          {appointments.map((apt) => (
            <div key={apt.id} className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 group hover:border-slate-200 transition-all w-full">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-1">
                  {format(new Date(apt.start_time), 'EEEE dd MMM • HH:mm')}
                </span>
                <h3 className="text-2xl font-black italic uppercase tracking-tight text-black">{apt.customer_name}</h3>
              </div>
              <span className="px-4 py-2 rounded-full text-[9px] font-black uppercase tracking-widest bg-emerald-50 text-emerald-700 border border-emerald-100">
                {apt.status || 'Bevestigd'}
              </span>
            </div>
          ))}
        </div>
      )}
    </main>
  )
} 