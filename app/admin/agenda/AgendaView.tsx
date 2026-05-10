'use client'
import { useEffect, useState } from 'react'
import { bookingService } from '@/services/bookingService'
import { createClient } from '@/lib/supabase/client'

export default function AgendaView({ salonId }: { salonId: string }) {
  const [bookings, setBookings] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('IEDEREEN')

  useEffect(() => {
    loadBookings()
  }, [])

  const loadBookings = async () => {
    try {
      const data = await bookingService.getAllBookings()
      setBookings(data || [])
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  const filtered = bookings.filter(b => 
    filter === 'IEDEREEN' || b.employees?.name?.toUpperCase() === filter
  )

  const stats = {
    count: filtered.length,
    revenue: filtered.reduce((acc, b) => acc + (b.total_price || 0), 0),
    hours: Math.round(filtered.reduce((acc, b) => acc + (b.total_duration || 0), 0) / 60 * 10) / 10
  }

  if (loading) return <div className="p-20 text-center font-black italic uppercase tracking-tighter text-slate-300">Laden...</div>

  return (
    <main className="p-8 max-w-[1400px] mx-auto bg-[#F8FAFC] min-h-screen">
      {/* STATS SECTIE - Herstelde verhoudingen */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-50 flex flex-col justify-center min-h-[200px]">
          <span className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] mb-2">Totaal Boekingen</span>
          <span className="text-6xl font-black italic tracking-tighter text-black">{stats.count}</span>
        </div>
        
        <div className="bg-black p-8 rounded-[2.5rem] shadow-xl flex flex-col justify-center text-white min-h-[220px] transform scale-105">
          <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-2">Verwachte Omzet</span>
          <span className="text-5xl font-black italic tracking-tighter italic text-white">€{stats.revenue}</span>
        </div>

        <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-50 flex flex-col justify-center min-h-[200px]">
          <span className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] mb-2">Totaal Werktijd</span>
          <span className="text-6xl font-black italic tracking-tighter text-black">{stats.hours} <small className="text-xl not-italic">u u r</small></span>
        </div>
      </div>

      {/* TITEL EN FILTER - Compacter design */}
      <div className="flex justify-between items-end mb-10 px-2">
        <div>
          <h1 className="text-6xl font-black italic uppercase tracking-tighter leading-none mb-2">Agenda</h1>
          <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.3em]">Live overzicht van boekingen</p>
        </div>

        <div className="flex bg-white p-1.5 rounded-2xl border border-slate-100 shadow-sm">
          {['IEDEREEN', 'MOOTJE', 'AHMED'].map(f => (
            <button 
              key={f} 
              onClick={() => setFilter(f)} 
              className={`px-6 py-2 rounded-xl text-[10px] font-black transition-all duration-300 ${filter === f ? 'bg-black text-white shadow-lg' : 'text-slate-300 hover:text-black'}`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* TABEL - Clean & Balanced */}
      <div className="bg-white rounded-[3rem] shadow-sm border border-slate-50 overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-slate-50/30">
            <tr>
              <th className="p-8 text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">Tijdstip</th>
              <th className="p-8 text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">Klantgegevens</th>
              <th className="p-8 text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">Behandeling</th>
              <th className="p-8 text-right text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">Kapper</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.map(b => (
              <tr key={b.id} className="group hover:bg-slate-50/50 transition-all">
                <td className="p-8 text-4xl font-black italic tracking-tighter text-black">
                  {new Date(b.booking_time).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}
                </td>
                <td className="p-8">
                  {/* Naam: van transparant/grijs naar vol zwart */}
                  <span className="block font-black text-2xl uppercase italic mb-0.5 text-black">
                    {b.customer_name}
                  </span>
                  {/* Email: van slate-300 naar slate-500 voor betere leesbaarheid */}
                  <span className="text-[11px] font-bold text-slate-500 italic leading-none">
                    {b.customer_email}
                  </span>
                </td>
                <td className="p-8">
                  <span className="block font-black text-sm uppercase mb-1 text-slate-700 leading-tight">{b.service_names}</span>
                  <span className="text-emerald-500 font-black text-[11px] uppercase">
                    €{b.total_price} • {b.total_duration} MIN
                  </span>
                </td>
                <td className="p-8 text-right">
                  <span className="inline-block bg-slate-50 px-4 py-1.5 rounded-xl font-black text-[9px] uppercase tracking-widest text-slate-300 group-hover:bg-black group-hover:text-white transition-all">
                    {b.employees?.name}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  )
}