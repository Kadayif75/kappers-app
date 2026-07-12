'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export default function RegisterSalonPage() {
  const router = useRouter()
  const supabase = createClient()

  // Form states
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [salonName, setSalonName] = useState('')
  const [slug, setSlug] = useState('')
  
  // States voor extra features
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Automatisch een slug genereren op basis van de salon naam
  const handleNameChange = (name: string) => {
    setSalonName(name)
    const generatedSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-') // Vervang spaties en speciale tekens door -
      .replace(/(^-|-$)+/g, '')    // Haal - aan het begin of eind weg
    setSlug(generatedSlug)
  }

  // Handmatige aanpassing van de slug opschonen (geen spaties of rare tekens toestaan)
  const handleSlugChange = (value: string) => {
    const cleanedSlug = value
      .toLowerCase()
      .replace(/\s+/g, '-')        // Spaties worden streepjes
      .replace(/[^a-z0-9-]+/g, '') // Verwijder alles wat geen letter, cijfer of streepje is
    setSlug(cleanedSlug)
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg(null)

    if (!email || !password || !salonName || !slug) {
      setErrorMsg('Vul alle velden in.')
      setLoading(false)
      return
    }

    try {
      // 1. Registreer de gebruiker in Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
      })

      if (authError) throw authError
      if (!authData.user) throw new Error('Registratie mislukt. Probeer het opnieuw.')

      const userId = authData.user.id

      // 2. Maak de nieuwe salon aan
      const { data: salonData, error: salonError } = await supabase
        .from('salons')
        .insert([{
          name: salonName,
          slug: slug,
          owner_id: userId
        }])
        .select()
        .single()

      if (salonError) throw salonError

      // 3. Koppel de manager in de salon_managers tabel
      const { error: managerError } = await supabase
        .from('salon_managers')
        .insert([{
          user_id: userId,
          salon_id: salonData.id,
          role: 'owner'
        }])

      if (managerError) throw managerError

      // Succes! Stuur ze direct door naar de admin agenda
      router.push('/admin/agenda')

    } catch (err: any) {
      console.error(err)
      setErrorMsg(err.message || 'Er ging iets mis tijdens de registratie.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-white flex items-center justify-center p-6 text-slate-900 font-sans">
      <div className="max-w-md w-full">
        <h1 className="text-4xl font-black uppercase italic tracking-tighter mb-2">Salon Aanmelden</h1>
        <p className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-8">Start je eigen online agenda in een paar stappen</p>

        {errorMsg && (
          <div className="p-4 bg-black text-white rounded-[1.5rem] text-[10px] font-black uppercase tracking-widest mb-6 text-center">
            ⚠ {errorMsg}
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Naam van de Salon</label>
            <input 
              type="text" 
              placeholder="Bijv. Barbier Centraal"
              value={salonName}
              onChange={(e) => handleNameChange(e.target.value)}
              className="w-full p-5 rounded-[1.5rem] bg-slate-50 border-none font-bold focus:ring-2 focus:ring-black outline-none transition-all"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Jouw unieke link (URL)</label>
            <div className="flex items-center bg-slate-50 rounded-[1.5rem] px-5 focus-within:ring-2 focus-within:ring-black transition-all">
              <span className="text-slate-400 font-medium text-sm pr-1 select-none">localhost:3000/</span>
              <input 
                type="text" 
                placeholder="salon-link"
                value={slug}
                onChange={(e) => handleSlugChange(e.target.value)}
                className="w-full p-5 pl-0 bg-transparent border-none font-bold outline-none"
              />
            </div>
          </div>

          <hr className="border-slate-100 my-6" />

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">E-mailadres (Admin login)</label>
            <input 
              type="email" 
              placeholder="naam@salon.nl"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full p-5 rounded-[1.5rem] bg-slate-50 border-none font-bold focus:ring-2 focus:ring-black outline-none transition-all"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Wachtwoord</label>
            <div className="relative flex items-center">
              <input 
                type={showPassword ? 'text' : 'password'} 
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full p-5 pr-14 rounded-[1.5rem] bg-slate-50 border-none font-bold focus:ring-2 focus:ring-black outline-none transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-5 text-sm hover:opacity-70 transition-all select-none"
              >
                {showPassword ? '👁️' : '👁️‍🗨️'}
              </button>
            </div>
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="w-full bg-black text-white p-6 rounded-[2rem] font-black uppercase tracking-widest text-[10px] shadow-2xl mt-6 transition-all active:scale-95 disabled:opacity-50"
          >
            {loading ? 'Account aanmaken...' : 'Meld mijn salon aan'}
          </button>
        </form>
      </div>
    </main>
  )
}