'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function CancelBookingPage() {
  const { id } = useParams()
  const router = useRouter()
  const [status, setStatus] = useState<'confirm' | 'loading' | 'success' | 'error'>('confirm')
  const supabase = createClient()

  const handleCancel = async () => {
    setStatus('loading')
    try {
      // Verwijder de boeking direct uit Supabase op basis van het ID uit de mail-link
      const { error } = await supabase
        .from('bookings')
        .delete()
        .eq('id', id)

      if (error) throw error
      setStatus('success')
    } catch (err) {
      console.error(err)
      setStatus('error')
    }
  }

  return (
    <main className="min-h-screen bg-white flex items-center justify-center p-4 text-center font-sans">
      <div className="max-w-md w-full">
        {status === 'confirm' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <h1 className="text-4xl font-black uppercase italic tracking-tighter mb-2">Afspraak annuleren?</h1>
            <p className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-8">Weet je zeker dat je je plek wilt opgeven?</p>
            <div className="space-y-3">
              <button 
                onClick={handleCancel}
                className="w-full bg-black text-white p-6 rounded-[2rem] font-black uppercase tracking-widest text-[10px] shadow-2xl transition-transform active:scale-95"
              >
                Ja, annuleer mijn afspraak
              </button>
              <button 
                onClick={() => router.push('/')}
                className="block w-full text-[10px] font-black uppercase tracking-widest text-slate-300 hover:text-black transition-colors py-2"
              >
                Nee, behoud mijn afspraak
              </button>
            </div>
          </div>
        )}

        {status === 'loading' && (
          <div className="animate-pulse">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Verwerken...</span>
            <h2 className="text-2xl font-black uppercase italic tracking-tighter mt-2">Afspraak wordt verwijderd</h2>
          </div>
        )}

        {status === 'success' && (
          <div className="animate-in zoom-in-95 duration-500">
            <div className="w-20 h-20 bg-black text-white rounded-full flex items-center justify-center text-3xl mx-auto mb-6 shadow-xl">✓</div>
            <h1 className="text-4xl font-black uppercase italic tracking-tighter mb-2">Geannuleerd</h1>
            <p className="text-slate-400 font-medium italic mb-8">Je afspraak is succesvol verwijderd. Je plek is weer vrij voor anderen.</p>
            <button 
              onClick={() => router.push('/')} 
              className="bg-white border-2 border-black px-10 py-4 rounded-full font-black text-[10px] uppercase tracking-widest hover:bg-black hover:text-white transition-all shadow-md"
            >
              Terug naar home
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="animate-in shake duration-300">
            <h1 className="text-4xl font-black uppercase italic tracking-tighter mb-2">Oeps!</h1>
            <p className="text-slate-400 font-medium italic mb-6">We konden deze afspraak niet vinden. Waarschijnlijk is hij al geannuleerd.</p>
            <button onClick={() => router.push('/')} className="text-[10px] font-black border-b-2 border-black pb-1 uppercase tracking-widest">Naar home</button>
          </div>
        )}
      </div>
    </main>
  )
}