'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'

export default function Home() {
  const [salons, setSalons] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchSalons = async () => {
      setLoading(true)
      try {
        const res = await fetch('/api/salons', { cache: 'no-store' })
        const data = await res.json()
        if (res.ok && data.success) {
          setSalons(data.salons || [])
        }
      } catch (e) {
        console.error('Fout bij ophalen salons:', e)
      } finally {
        setLoading(false)
      }
    }
    fetchSalons()
  }, [])

  if (loading) return (
    <div className="flex min-h-screen items-center justify-center font-sans font-bold text-slate-400 animate-pulse">
      Laden...
    </div>
  )

  return (
    <main className="flex min-h-screen flex-col items-center p-8 md:p-24 bg-white text-black font-sans">
      <div className="w-full max-w-xl text-center">
        {/* Header Section */}
        <h1 className="text-4xl font-black mb-2 uppercase italic tracking-tighter">
          Kappers Boekingssysteem ✂️
        </h1>
        <p className="text-slate-400 font-medium mb-12">
          Kies een vestiging om direct een afspraak te maken
        </p>
        
        {/* Salon List */}
        <div className="grid gap-4 text-left">
          {salons.length > 0 ? (
            salons.map((salon) => (
              <Link 
                key={salon.id}
                href={`/${salon.slug}`}
                className="group p-8 bg-slate-50 border-2 border-slate-50 rounded-[2.5rem] transition-all hover:border-black hover:bg-white hover:shadow-2xl flex justify-between items-center"
              >
                <div>
                  <h2 className="font-black text-2xl uppercase italic tracking-tight group-hover:text-black">
                    {salon.name}
                  </h2>
                  <p className="text-xs font-black text-slate-400 uppercase tracking-[0.2em] mt-1">
                    📍 Bekijk beschikbaarheid
                  </p>
                </div>
                
                <div className="w-12 h-12 bg-black text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all transform translate-x-4 group-hover:translate-x-0">
                  <span className="text-xl">→</span>
                </div>
              </Link>
            ))
          ) : (
            <p className="text-center text-slate-400 italic">Geen salons gevonden.</p>
          )}
        </div>

        {/* Footer info */}
        <div className="mt-16 pt-8 border-t border-slate-100">
          <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.3em]">
            Powered by BarberConnect
          </p>
        </div>
      </div>
    </main>
  )
}