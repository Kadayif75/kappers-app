'use client'
import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

function InviteContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const router = useRouter()

  const [invitation, setInvitation] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [password, setPassword] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    async function verifyToken() {
      if (!token) {
        setErrorMsg('Geen geldige uitnodigingscode gevonden.')
        setLoading(false)
        return
      }

      // Zoek de uitnodiging op in de database via de unieke token
      const { data, error } = await supabase
        .from('salon_invitations')
        .select('*')
        .eq('token', token)
        .eq('status', 'pending')
        .single()

      if (error || !data) {
        setErrorMsg('Deze uitnodiging is niet meer geldig of al geaccepteerd.')
      } else {
        setInvitation(data)
      }
      setLoading(false)
    }
    verifyToken()
  }, [token])

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 6) {
      setErrorMsg('Wachtwoord moet minimaal 6 tekens lang zijn.')
      return
    }

    setLoading(true)
    setErrorMsg(null)

    try {
      // 1. Maak de gebruiker aan in Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: invitation.email,
        password: password,
        options: {
          data: {
            first_name: invitation.name,
            role: 'employee'
          },
          emailRedirectTo: undefined 
        }
      })

      if (authError) throw new Error(authError.message)
      if (!authData?.user?.id) throw new Error('Geen User ID ontvangen uit Supabase Auth.')

      // 2. AANPASSING: Update direct de status van de uitnodiging naar 'accepted'
      // Dit zorgt ervoor dat de linkerkaart per direct verdwijnt in het admin overzicht
      const { error: inviteUpdateError } = await supabase
        .from('salon_invitations')
        .update({ status: 'accepted' })
        .eq('id', invitation.id)

      if (inviteUpdateError) throw new Error(`Uitnodiging status bijwerken mislukt: ${inviteUpdateError.message}`)

      // 3. Maak direct het actieve kapperprofiel aan gekoppeld aan de nieuwe user.id
      const { error: empError } = await supabase
        .from('employees')
        .insert([
          {
            user_id: authData.user.id,
            name: invitation.name,
            salon_id: invitation.salon_id,
            start_time: '09:00',
            end_time: '18:00',
            slot_duration: 30,
            working_days: [1, 2, 3, 4, 5],
            is_active: true
          }
        ])

      if (empError) throw new Error(`Kapperprofiel aanmaken mislukt: ${empError.message}`)

      // 4. Log uit om achtergrond-sessie conflicten te vermijden
      await supabase.auth.signOut()

      setSuccess(true)
      setTimeout(() => {
        router.push('/login')
      }, 3000)

    } catch (err: any) {
      setErrorMsg(err.message)
      setLoading(false)
    }
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm">Uitnodiging controleren...</div>

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-slate-900 font-sans">
      <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100">
        {errorMsg && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium mb-4">
            ⚠️ {errorMsg}
          </div>
        )}

        {success ? (
          <div className="text-center space-y-3">
            <span className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xl font-bold mx-auto">✓</span>
            <h2 className="text-xl font-bold">Uitnodiging geaccepteerd!</h2>
            <p className="text-sm text-slate-500">Je account is aangemaakt. Je wordt nu doorgestuurd naar het loginscherm...</p>
          </div>
        ) : invitation ? (
          <form onSubmit={handleAccept} className="space-y-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight">Uitnodiging accepteren</h2>
              <p className="text-xs text-slate-500 mt-1">Hallo {invitation.name}, kies een wachtwoord om je account te activeren.</p>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">E-mailadres</label>
              <input type="email" value={invitation.email} disabled className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-100 text-slate-500 outline-none cursor-not-allowed" />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Kies een wachtwoord</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" placeholder="Minimaal 6 tekens" required />
            </div>

            <button type="submit" className="w-full bg-slate-950 text-white p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-800 transition-all mt-2">
              Account activeren
            </button>
          </form>
        ) : null}
      </div>
    </main>
  )
}

export default function InvitePage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm">Laden...</div>}>
      <InviteContent />
    </Suspense>
  )
}