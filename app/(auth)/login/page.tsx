'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase' // Check of dit pad klopt naar je supabase.ts!
import { useRouter } from 'next/navigation'

export default function LoginPage() {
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
      alert("Oei: " + error.message)
      setLoading(false)
      return
    }

    router.push('/admin/')
    router.refresh()
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-white p-6 text-black">
      <div className="w-full max-w-md border-2 border-black p-10 rounded-none shadow-[20px_20px_0px_0px_rgba(0,0,0,1)]">
        <h1 className="text-4xl font-black italic uppercase mb-8">Login Access</h1>
        
        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="text-xs font-bold uppercase tracking-tighter block mb-2">E-mail</label>
            <input 
              type="email" 
              value={email} 
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border-2 border-black p-4 text-lg font-bold outline-none focus:bg-yellow-50"
              placeholder="naam@barbershop.nl"
              required
            />
          </div>
          <div>
            <label className="text-xs font-bold uppercase tracking-tighter block mb-2">Wachtwoord</label>
            <input 
              type="password" 
              value={password} 
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border-2 border-black p-4 text-lg font-bold outline-none focus:bg-yellow-50"
              placeholder="••••••••"
              required
            />
          </div>
          <button 
            disabled={loading}
            className="w-full bg-black text-white p-5 font-black uppercase tracking-widest hover:bg-emerald-500 transition-colors disabled:opacity-50"
          >
            {loading ? 'Verifiëren...' : 'Enter Dashboard'}
          </button>
        </form>
      </div>
    </main>
  )
}