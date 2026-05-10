'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export default function LoginForm({ salonName }: { salonName: string }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      alert("Fout bij inloggen: " + error.message)
      setLoading(false)
      return
    }

    router.push('/admin/agenda')
    router.refresh()
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-white p-6 text-black">
      <div className="w-full max-w-md border-2 border-black p-10 rounded-none shadow-[20px_20px_0px_0px_rgba(0,0,0,1)]">
        
        <h1 className="text-4xl font-black italic uppercase mb-2 leading-none">
          {salonName}
        </h1>
        <p className="text-[11px] font-black uppercase tracking-[0.3em] mb-10 text-slate-400">
          Admin Portaal
        </p>
        
        <form onSubmit={handleLogin} className="space-y-8">
          {/* EMAIL VELD */}
          <div>
            <label className="text-[11px] font-black uppercase tracking-widest block mb-3 ml-1 text-black">
              E-mail Adres
            </label>
            <input 
              type="email" 
              value={email} 
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border-2 border-black p-4 text-lg font-bold outline-none focus:bg-yellow-50 transition-colors placeholder:text-slate-300" 
              placeholder="naam@barbershop.nl"
              required
            />
          </div>

          {/* WACHTWOORD VELD */}
          <div>
            <label className="text-[11px] font-black uppercase tracking-widest block mb-3 ml-1 text-black">
              Wachtwoord
            </label>
            <input 
              type="password" 
              value={password} 
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border-2 border-black p-4 text-lg font-bold outline-none focus:bg-yellow-50 transition-colors placeholder:text-slate-300" 
              placeholder="••••••••"
              required
            />
          </div>

          {/* LOGIN KNOP */}
          <button 
            disabled={loading}
            className="w-full bg-black text-white p-5 font-black uppercase tracking-[0.2em] hover:bg-emerald-500 active:translate-x-1 active:translate-y-1 active:shadow-none transition-all disabled:opacity-50"
            style={{ boxShadow: loading ? 'none' : '6px 6px 0px 0px rgba(0,0,0,1)' }}
          >
            {loading ? 'Verifiëren...' : 'Enter Dashboard'}
          </button>
        </form>

        <div className="mt-10 pt-6 border-t border-slate-100 text-[9px] font-bold text-slate-300 uppercase tracking-[0.4em] text-center">
          Secure Environment
        </div>
      </div>
    </main>
  )
}