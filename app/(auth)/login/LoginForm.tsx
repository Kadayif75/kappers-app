'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function LoginForm({ salonName }: { salonName: string }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  
  const router = useRouter()
  const supabase = createClient()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg(null)

    try {
      // 1. Log in via de cookie-based Supabase Client
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (authError) throw authError
      if (!authData?.user) throw new Error('Inloggen mislukt.')

      const userId = authData.user.id

      // 2. Check EERST of de user een medewerker (employee) is
      const { data: employee } = await supabase
        .from('employees')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle()

      if (employee) {
        router.refresh()
        router.replace('/employee/dashboard')
        return
      }

      // 3. Check DAN pas of de user een manager is
      const { data: manager } = await supabase
        .from('salon_managers')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle()

      if (manager) {
        router.refresh()
        router.replace('/admin/agenda')
        return
      }

      // 4. Geen van beiden gevonden
      throw new Error('Dit account is niet gekoppeld aan een salon of medewerker.')

    } catch (err: any) {
      setErrorMsg(err.message)
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-slate-900 font-sans">
      <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 transition-all">
        <div className="text-center mb-8">
          <p className="text-xs font-medium uppercase tracking-widest text-slate-400">
            Admin Portaal - {salonName}
          </p>
        </div>
        
        {errorMsg && (
          <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex items-center gap-2">
            <span>⚠️</span>
            <span>{errorMsg}</span>
          </div>
        )}
        
        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-2">
              E-mailadres
            </label>
            <input 
              type="email" 
              value={email} 
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-slate-200 rounded-xl p-3.5 text-sm font-medium outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 transition-all placeholder:text-slate-400 bg-slate-50/50 text-black" 
              placeholder="naam@barbershop.nl"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-2">
              Wachtwoord
            </label>
            <div className="relative">
              <input 
                type={showPassword ? 'text' : 'password'} 
                value={password} 
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-slate-200 rounded-xl p-3.5 pr-12 text-sm font-medium outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 transition-all placeholder:text-slate-400 bg-slate-50/50 text-black" 
                placeholder="••••••••"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-900 transition-colors px-2 py-1"
              >
                {showPassword ? 'Verberg' : 'Toon'}
              </button>
            </div>
          </div>

          <button 
            disabled={loading}
            type="submit"
            className="w-full bg-slate-950 text-white p-4 rounded-xl font-semibold text-sm hover:bg-slate-800 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none shadow-sm mt-2"
          >
            {loading ? 'Verifiëren...' : 'Inloggen'}
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-slate-100 text-center">
          <p className="text-xs font-semibold text-slate-500 mb-3">Nog geen eigen salon?</p>
          <Link 
            href="/register" 
            className="inline-block w-full text-center border-2 border-slate-900 text-slate-900 font-bold text-xs uppercase tracking-widest p-3.5 rounded-xl hover:bg-slate-900 hover:text-white transition-all shadow-sm"
          >
            Nieuwe Salon Registreren →
          </Link>
        </div>

        <div className="mt-6 pt-4 text-[10px] font-medium text-slate-400 uppercase tracking-widest text-center">
          Beveiligde Omgeving
        </div>
      </div>
    </main>
  )
}